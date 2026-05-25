import express from 'express';
import { tavily } from '@tavily/core';
import { OpenRouter } from "@openrouter/sdk";
import { SYSTEM_PROMPT, USER_PROMPT } from './prompt';
import 'dotenv/config';
import { middleware } from './middleware';
import cors from "cors";
import { prisma } from './db';

const app = express();
const TavilyClient = tavily({ apiKey: process.env.TAVILY_API_KEY });
const OpenRouterClient = new OpenRouter({
    apiKey: process.env.OPENROUTER_API_KEY
});

app.use(express.json());
app.use(cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
    credentials: true,
}));

// Health check
app.get('/', (req, res) => {
    return res.json({ res: "welcome to perplexity" });
});

// Helper: generate slug from text
function generateSlug(text: string): string {
    return text
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/\s+/g, '-')
        .slice(0, 80);
}

// List all conversations for the user
app.get("/conversations", middleware, async (req, res) => {
    try {
        const conversations = await prisma.conversation.findMany({
            where: { userId: req.userId! },
            include: {
                messages: {
                    orderBy: { createdAt: 'desc' },
                    take: 1,
                }
            }
        });

        // Sort by most recent message
        conversations.sort((a, b) => {
            const aDate = a.messages[0]?.createdAt ?? new Date(0);
            const bDate = b.messages[0]?.createdAt ?? new Date(0);
            return new Date(bDate).getTime() - new Date(aDate).getTime();
        });

        res.json(conversations.map(c => ({
            id: c.id,
            title: c.title,
            slug: c.slug,
            lastMessage: c.messages[0] ?? null,
        })));
    } catch (err) {
        console.error("Error fetching conversations:", err);
        res.status(500).json({ message: "Failed to fetch conversations" });
    }
});

// Get a single conversation with all messages
app.get("/conversation/:conversationId", middleware, async (req, res) => {
    try {
        const conversation = await prisma.conversation.findFirst({
            where: {
                id: req.params.conversationId,
                userId: req.userId!,
            },
            include: {
                messages: {
                    orderBy: { createdAt: 'asc' },
                }
            }
        });

        if (!conversation) {
            return res.status(404).json({ message: "Conversation not found" });
        }

        res.json(conversation);
    } catch (err) {
        console.error("Error fetching conversation:", err);
        res.status(500).json({ message: "Failed to fetch conversation" });
    }
});

// Delete a conversation
app.delete("/conversation/:conversationId", middleware, async (req, res) => {
    try {
        const conversation = await prisma.conversation.findFirst({
            where: {
                id: req.params.conversationId,
                userId: req.userId!,
            }
        });

        if (!conversation) {
            return res.status(404).json({ message: "Conversation not found" });
        }

        // Delete messages first (foreign key)
        await prisma.message.deleteMany({
            where: { conversationId: conversation.id }
        });

        await prisma.conversation.delete({
            where: { id: conversation.id }
        });

        res.json({ message: "Conversation deleted" });
    } catch (err) {
        console.error("Error deleting conversation:", err);
        res.status(500).json({ message: "Failed to delete conversation" });
    }
});

// Ask a question (main endpoint)
app.post('/perplexity_ask', middleware, async (req, res) => {
    try {
        const query = req.body.query;
        if (!query) {
            return res.status(400).json({ message: "Query is required" });
        }

        const conversationId = req.body.conversationId;

        // Get or create conversation
        let conversation;
        if (conversationId) {
            conversation = await prisma.conversation.findFirst({
                where: { id: conversationId, userId: req.userId! }
            });
            if (!conversation) {
                return res.status(404).json({ message: "Conversation not found" });
            }
        } else {
            const title = query.slice(0, 50);
            const slug = generateSlug(query);
            conversation = await prisma.conversation.create({
                data: {
                    title,
                    slug,
                    userId: req.userId!,
                }
            });
        }

        // Web search
        const WebSearchResponse = await TavilyClient.search(query, {
            searchDepth: "advanced"
        });
        const WebSearchResult = WebSearchResponse.results;

        // Build prompt
        const prompt = USER_PROMPT
            .replace("{{WEB_SEARCH_RESULTS}}", JSON.stringify(WebSearchResult))
            .replace("{{USER_QUERY}}", query);

        // LLM call
        const LLMResponse = await OpenRouterClient.chat.send({
            chatRequest: {
                model: process.env.MODEL,
                messages: [
                    { role: "user", content: prompt },
                    { role: "system", content: SYSTEM_PROMPT }
                ],
                stream: true,
                response_format: {
                    "type": "json_schema",
                    "json_schema": {
                        "answer": "string",
                        "follow ups": "[string]"
                    }
                }
            }
        });

        // Stream response
        let fullResponse = '';
        for await (const chunk of LLMResponse) {
            const content = chunk.choices?.[0]?.delta?.content;
            if (content) {
                fullResponse += content;
                res.write(content);
            }
        }

        // Send sources as full objects
        const sources = WebSearchResult.map(result => ({
            title: result.title,
            url: result.url,
            snippet: result.content?.slice(0, 200) ?? '',
        }));
        res.write("<SOURCES>\n");
        res.write(JSON.stringify(sources));
        res.write("</SOURCES>\n");

        // Send conversation ID
        res.write(`<CONVERSATION_ID>${conversation.id}</CONVERSATION_ID>\n`);

        res.end();

        // Save messages to DB (after stream ends)
        await prisma.message.create({
            data: {
                content: query,
                role: "User",
                conversationId: conversation.id,
            }
        });
        await prisma.message.create({
            data: {
                content: fullResponse,
                role: "Assistant",
                conversationId: conversation.id,
            }
        });

        // Update conversation title if first message
        if (!conversationId) {
            await prisma.conversation.update({
                where: { id: conversation.id },
                data: { title: query.slice(0, 80) }
            });
        }

    } catch (err) {
        console.error("Error in /perplexity_ask:", err);
        if (!res.headersSent) {
            res.status(500).json({ message: "Failed to process question" });
        } else {
            res.end();
        }
    }
});

// Follow-up questions
app.post("/perplexity_ask/followups", middleware, async (req, res) => {
    try {
        const { query, conversationId } = req.body;

        if (!query || !conversationId) {
            return res.status(400).json({ message: "Query and conversationId are required" });
        }

        // Load conversation and messages
        const conversation = await prisma.conversation.findFirst({
            where: { id: conversationId, userId: req.userId! },
            include: {
                messages: { orderBy: { createdAt: 'asc' } }
            }
        });

        if (!conversation) {
            return res.status(404).json({ message: "Conversation not found" });
        }

        // Web search for the follow-up
        const WebSearchResponse = await TavilyClient.search(query, {
            searchDepth: "advanced"
        });
        const WebSearchResult = WebSearchResponse.results;

        // Build message history for context
        const messageHistory = conversation.messages.map(msg => ({
            role: msg.role === "User" ? "user" : "assistant" as const,
            content: msg.content,
        }));

        // Add new query with search context
        const prompt = USER_PROMPT
            .replace("{{WEB_SEARCH_RESULTS}}", JSON.stringify(WebSearchResult))
            .replace("{{USER_QUERY}}", query);

        messageHistory.push({ role: "user" as const, content: prompt });

        // LLM call with full history
        const LLMResponse = await OpenRouterClient.chat.send({
            chatRequest: {
                model: process.env.MODEL,
                messages: [
                    ...messageHistory,
                    { role: "system", content: SYSTEM_PROMPT }
                ],
                stream: true,
                response_format: {
                    "type": "json_schema",
                    "json_schema": {
                        "answer": "string",
                        "follow ups": "[string]"
                    }
                }
            }
        });

        // Stream response
        let fullResponse = '';
        for await (const chunk of LLMResponse) {
            const content = chunk.choices?.[0]?.delta?.content;
            if (content) {
                fullResponse += content;
                res.write(content);
            }
        }

        // Send sources
        const sources = WebSearchResult.map(result => ({
            title: result.title,
            url: result.url,
            snippet: result.content?.slice(0, 200) ?? '',
        }));
        res.write("<SOURCES>\n");
        res.write(JSON.stringify(sources));
        res.write("</SOURCES>\n");

        // Send conversation ID
        res.write(`<CONVERSATION_ID>${conversation.id}</CONVERSATION_ID>\n`);

        res.end();

        // Save messages to DB
        await prisma.message.create({
            data: {
                content: query,
                role: "User",
                conversationId: conversation.id,
            }
        });
        await prisma.message.create({
            data: {
                content: fullResponse,
                role: "Assistant",
                conversationId: conversation.id,
            }
        });

    } catch (err) {
        console.error("Error in /perplexity_ask/followups:", err);
        if (!res.headersSent) {
            res.status(500).json({ message: "Failed to process follow-up" });
        } else {
            res.end();
        }
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});