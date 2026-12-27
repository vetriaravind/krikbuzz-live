
const express = require("express");

const Chat = require("../models/Chat");
const Match = require("../models/Match");
const User = require("../models/User");

const generateGroqResponse = require("../services/groqService");
const classifyMessage = require("../services/toxicityService");

const {
    verifyToken,
    authorizeRoles
} = require("../middleware/authMiddleware");

const router = express.Router();

const messageTracker = new Map();

const MESSAGE_LIMIT = 5;
const TIME_WINDOW = 10000;
const MODERATION_TIMEOUT = 20000;

const withTimeout = (promise, timeout, message) => {
    return Promise.race([
        promise,
        new Promise((_, reject) => {
            setTimeout(() => reject(new Error(message)), timeout);
        })
    ]);
};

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

            const matchId = req.params.id;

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

            // NLP moderation
            let nlpResult;

            try {
                console.log(`[CHAT ${requestId}] NLP started`);

                nlpResult = await withTimeout(
                    classifyMessage(cleanText),
                    MODERATION_TIMEOUT,
                    "NLP moderation timed out"
                );

                console.log(
                    `[CHAT ${requestId}] NLP result:`,
                    nlpResult.category
                );
            } catch (error) {
                console.error(
                    `[CHAT ${requestId}] NLP failed:`,
                    error.message
                );

                return res.status(503).json({
                    message: "Message moderation is temporarily unavailable. Please try again."
                });
            }

            if (!nlpResult || !nlpResult.category) {
                return res.status(503).json({
                    message: "Could not verify message moderation."
                });
            }

            if (nlpResult.category === "FLAGGED") {
                let aiDecision = "";

                try {
                    console.log(`[CHAT ${requestId}] Groq moderation started`);

                    const prompt = `
You are a cricket fan chat moderation system.

Reject:
- Personal abuse and insults
- Hate speech and discrimination
- Threats and harassment
- Explicit sexual content
- Spam and malicious content

Allow:
- Normal cricket discussions
- Friendly jokes
- Cricket criticism
- Team support
- Normal disagreements

A negative opinion about a player or team is not automatically abuse.

Return exactly one word: ALLOW or REJECT.

Message:
${JSON.stringify(cleanText)}
`;

                    const result = await withTimeout(
                        generateGroqResponse(prompt),
                        12000,
                        "Groq moderation timed out"
                    );

                    aiDecision = result
                        .trim()
                        .toUpperCase()
                        .replace(/[^A-Z]/g, "");

                } catch (error) {
                    console.error(
                        `[CHAT ${requestId}] Groq unavailable:`,
                        error.message
                    );

                    // Availability fallback:
                    // allow when AI moderation is unavailable.
                    aiDecision = "ALLOW";
                }

                if (aiDecision === "REJECT") {
                    return res.status(422).json({
                        message: "Message rejected by AI moderation"
                    });
                }

                if (aiDecision !== "ALLOW") {
                    return res.status(503).json({
                        message: "Could not verify message moderation."
                    });
                }
            } else if (
                nlpResult.category !== "SAFE" &&
                nlpResult.category !== "UNCERTAIN"
            ) {
                return res.status(503).json({
                    message: "Unknown moderation result."
                });
            }

            // Find user
            const user = await User.findById(userId);

            if (!user) {
                return res.status(404).json({
                    message: "User not found"
                });
            }

            // Save message
            const chat = await Chat.create({
                matchId,
                userId,
                name: user.name || "Fan",
                text: cleanText,
                isModerated: true
            });

            // Record only successfully saved messages
            messageTracker.set(userKey, [
                ...recentMessages,
                Date.now()
            ]);

            // Clean expired rate-limit records
            for (const [key, timestamps] of messageTracker.entries()) {
                const active = timestamps.filter(
                    time => Date.now() - time < TIME_WINDOW
                );

                if (active.length === 0) {
                    messageTracker.delete(key);
                } else {
                    messageTracker.set(key, active);
                }
            }

            // Broadcast message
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

            console.log(`[CHAT ${requestId}] Message saved successfully`);

            return res.status(201).json({
                message: "Message sent successfully",
                chat
            });

        } catch (error) {
            console.error(
                `[CHAT ${requestId}] Server error:`,
                error.message
            );

            return res.status(500).json({
                message: "Failed to send chat message"
            });
        }
    }
);

// Get recent messages
router.get("/:id/chat", async (req, res) => {
    try {
        const chats = await Chat.find({
            matchId: req.params.id
        })
            .sort({ createdAt: -1 })
            .limit(100)
            .populate("userId", "name")
            .lean();

        return res.status(200).json({
            chats: chats.reverse()
        });

    } catch (error) {
        console.error("Get chat error:", error.message);

        return res.status(500).json({
            message: "Failed to fetch chat messages"
        });
    }
});

module.exports = router;
