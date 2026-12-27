
const express = require("express");

const Chat = require("../models/Chat");
const Match = require("../models/Match");
const User = require("../models/User");

const classifyMessage = require("../services/toxicityService");

const {
    verifyToken,
    authorizeRoles
} = require("../middleware/authMiddleware");

const router = express.Router();

const messageTracker = new Map();

const MESSAGE_LIMIT = 5;
const TIME_WINDOW = 10000;
const MODERATION_TIMEOUT = 15000;

const withTimeout = (promise, timeout, message) => {
    return Promise.race([
        promise,
        new Promise((_, reject) => {
            setTimeout(() => reject(new Error(message)), timeout);
        })
    ]);
};

// POST: Send and moderate chat message
router.post(
    "/:id/chat",
    verifyToken,
    authorizeRoles("fan"),
    async (req, res) => {
        const requestId = `${Date.now()}-${Math.random()
            .toString(36).slice(2, 8)}`;

        console.log(`[CHAT ${requestId}] POST received`);

        try {
            const { text } = req.body || {};
            const userId = req.user.id || req.user._id;
            const matchId = req.params.id;

            if (
                typeof text !== "string" ||
                !text.trim()
            ) {
                return res.status(400).json({
                    message: "Message cannot be empty"
                });
            }

            const cleanText = text.trim();

            if (cleanText.length > 300) {
                return res.status(400).json({
                    message: "Message cannot exceed 300 characters"
                });
            }

            const match = await Match.findOne({ matchId });

            if (!match) {
                return res.status(404).json({
                    message: "Match not found"
                });
            }

            const now = Date.now();
            const userKey = String(userId);

            const recentMessages = (
                messageTracker.get(userKey) || []
            ).filter(time => now - time < TIME_WINDOW);

            if (recentMessages.length >= MESSAGE_LIMIT) {
                return res.status(429).json({
                    message: "You have reached the message limit. Please wait 10 seconds."
                });
            }

            // Step 1: Local moderation
            console.log(`[CHAT ${requestId}] Moderation started`);

            let moderation;

            try {
                moderation = await withTimeout(
                    classifyMessage(cleanText),
                    MODERATION_TIMEOUT,
                    "Message moderation timed out"
                );
            } catch (error) {
                console.error(
                    `[CHAT ${requestId}] Moderation failed:`,
                    error.message
                );

                return res.status(503).json({
                    message: "Message moderation is temporarily unavailable."
                });
            }

            console.log(
                `[CHAT ${requestId}] Moderation result:`,
                moderation.category
            );

            if (!moderation || !moderation.category) {
                return res.status(503).json({
                    message: "Could not verify message moderation."
                });
            }

            // IMPORTANT:
            // A locally flagged message is rejected immediately.
            // No AI provider can override this decision.
            if (moderation.category === "FLAGGED") {
                console.log(
                    `[CHAT ${requestId}] Message rejected by local moderation`
                );

                return res.status(422).json({
                    message: "Abusive or inappropriate message detected. Please keep the conversation respectful."
                });
            }

            if (moderation.category !== "SAFE") {
                return res.status(503).json({
                    message: "Message needs further moderation. Please try again."
                });
            }

            // Step 2: Find user
            const user = await User.findById(userId);

            if (!user) {
                return res.status(404).json({
                    message: "User not found"
                });
            }

            // Step 3: Save accepted message
            const chat = await Chat.create({
                matchId,
                userId,
                name: user.name || "Fan",
                text: cleanText,
                isModerated: true
            });

            // Count successfully saved messages only
            messageTracker.set(userKey, [
                ...recentMessages,
                Date.now()
            ]);

            // Clean expired rate-limit records
            for (const [key, timestamps] of messageTracker.entries()) {
                const activeTimestamps = timestamps.filter(
                    time => Date.now() - time < TIME_WINDOW
                );

                if (activeTimestamps.length === 0) {
                    messageTracker.delete(key);
                } else {
                    messageTracker.set(key, activeTimestamps);
                }
            }

            // Step 4: Broadcast accepted message
            const io = req.app.get("io");

            if (io) {
                io.to(`match:${matchId}`).emit("chat", {
                    _id: chat._id,
                    matchId: chat.matchId,
                    userId: chat.userId,
                    name: chat.name,
                    text: chat.text,
                    createdAt: chat.createdAt
                });
            }

            console.log(
                `[CHAT ${requestId}] Message saved successfully`
            );

            return res.status(201).json({
                message: "Message sent successfully",
                chat
            });

        } catch (error) {
            console.error(
                `[CHAT ${requestId}] Chat error:`,
                error.message
            );

            return res.status(500).json({
                message: "Failed to send chat message"
            });
        }
    }
);

// GET: Retrieve recent chat messages
router.get("/:id/chat", async (req, res) => {
    try {
        const chats = await Chat.find({
            matchId: req.params.id
        })
            .sort({ createdAt: -1 })
            .limit(100)
            .populate("userId", "name");

        return res.status(200).json({
            chats: chats.reverse()
        });

    } catch (error) {
        console.error(
            "Get chat error:",
            error.message
        );

        return res.status(500).json({
            message: "Failed to fetch chat messages"
        });
    }
});

module.exports = router;
