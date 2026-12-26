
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

// POST: Send and moderate chat message
router.post(
    "/:id/chat",
    verifyToken,
    authorizeRoles("fan"),
    async (req, res) => {
        try {
            const { text } = req.body;
            const userId = req.user.id || req.user._id;

            if (
                !text ||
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

            const match = await Match.findOne({
                matchId: req.params.id
            });

            if (!match) {
                return res.status(404).json({
                    message: "Match not found"
                });
            }

            // Rate limit: 5 attempts per 10 seconds
            const now = Date.now();
            const userKey = String(userId);

            const recentMessages = (
                messageTracker.get(userKey) || []
            ).filter((time) => now - time < 10000);

            if (recentMessages.length >= 5) {
                return res.status(429).json({
                    message: "Message limit reached. Try again later."
                });
            }

            messageTracker.set(userKey, [
                ...recentMessages,
                now
            ]);

            // Step 1: Local NLP moderation
            let nlpResult;

            try {
                nlpResult = await classifyMessage(cleanText);
            } catch (error) {
                console.error(
                    "NLP moderation error:",
                    error.message
                );

                return res.status(503).json({
                    message: "Local moderation is unavailable. Please try again."
                });
            }

            console.log(
                "NLP classification:",
                nlpResult.category
            );

            // Step 2: Only flagged or uncertain messages go to Groq
            if (nlpResult.category !== "SAFE") {
                let aiDecision;

                try {
                    const prompt = `
You are a cricket fan chat moderation system.

Review this message.

REJECT:
- Personal abuse and insults
- Hate speech and discrimination
- Threats and harassment
- Explicit sexual content
- Spam and malicious content

ALLOW:
- Normal cricket discussions
- Friendly jokes
- Cricket criticism
- Team support
- Normal disagreements

A negative opinion about a player or team is not automatically abuse.

Return ONLY one word:
ALLOW
or
REJECT

Message:
${JSON.stringify(cleanText)}
`;

                    const result = await generateGroqResponse(prompt);

                    aiDecision = result
                        .trim()
                        .toUpperCase()
                        .replace(/[^A-Z]/g, "");

                } catch (error) {
                    console.error(
                        "Groq moderation error:",
                        error.message
                    );

                    return res.status(503).json({
                        message: "Groq moderation is temporarily unavailable. Please try again."
                    });
                }

                if (
                    aiDecision !== "ALLOW" &&
                    aiDecision !== "REJECT"
                ) {
                    return res.status(503).json({
                        message: "Could not verify message moderation."
                    });
                }

                if (aiDecision === "REJECT") {
                    return res.status(422).json({
                        message: "Message rejected by AI moderation"
                    });
                }
            }

            // Step 3: Save accepted message
            const user = await User.findById(userId);

            if (!user) {
                return res.status(404).json({
                    message: "User not found"
                });
            }

            const chat = await Chat.create({
                matchId: req.params.id,
                userId,
                name: user.name || "Fan",
                text: cleanText,
                isModerated: true
            });

            // Step 4: Broadcast to connected fans
            const io = req.app.get("io");

            if (io) {
                io.to(`match:${req.params.id}`).emit("chat", {
                    _id: chat._id,
                    matchId: chat.matchId,
                    userId: chat.userId,
                    name: chat.name,
                    text: chat.text,
                    createdAt: chat.createdAt
                });
            }

            return res.status(201).json({
                message: "Message sent successfully",
                chat
            });

        } catch (error) {
            console.error("Chat error:", error.message);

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
        console.error("Get chat error:", error.message);

        return res.status(500).json({
            message: "Failed to fetch chat messages"
        });
    }
});

module.exports = router;
