import type { Request, Response, NextFunction } from 'express'
import { createSupabaseClient } from './client'
import { prisma } from './db'

// Extend Express Request type to include userId
declare global {
    namespace Express {
        interface Request {
            userId?: string
        }
    }
}

const client = createSupabaseClient();

export async function middleware(req: Request, res: Response, next: NextFunction) {
    const token = req.headers.authorization;

    if (!token) {
        return res.status(401).json({ message: "Authorization token required" });
    }

    try {
        const data = await client.auth.getUser(token);
        const userId = data.data.user?.id;

        if (!userId) {
            return res.status(403).json({ message: "Invalid or expired token" });
        }

        await prisma.user.upsert({
            where: { id: userId },
            update: {
                email: data.data.user?.email,
                name: data.data.user?.user_metadata.full_name,
            },
            create: {
                id: userId,
                email: data.data.user?.email,
                provider: data.data.user?.app_metadata.provider === "google" ? "Google" : "Github",
                name: data.data.user?.user_metadata.full_name,
                supabassID: userId,
            }
        });

        req.userId = userId;
        next();
    } catch (err) {
        console.error("Auth middleware error:", err);
        return res.status(500).json({ message: "Authentication failed" });
    }
}