
const express = require("express");

const Match = require("../models/Match");
const Ball = require("../models/Ball");
const Prediction = require("../models/Prediction");

const {
    verifyToken,
    authorizeRoles
} = require("../middleware/authMiddleware");

const router = express.Router();

const buckets = ["0-5", "6-10", "11+"];

const getBucket = (runs) => {
    if (runs <= 5) return "0-5";
    if (runs <= 10) return "6-10";
    return "11+";
};

// Score predictions for completed overs
const scoreCompletedOvers = async (matchId, match) => {
    const predictions = await Prediction.find({
        matchId,
        scored: false
    });

    for (const prediction of predictions) {
        const balls = await Ball.find({
            matchId,
            innings: prediction.innings,
            over: prediction.over
        }).sort({ seq: 1 });

        if (balls.length === 0) continue;

        const legalBalls = balls.filter(ball => ball.isLegal).length;

        const overCompleted =
            legalBalls >= 6 ||
            match.status === "completed";

        if (!overCompleted) continue;

        const totalRuns = balls.reduce(
            (sum, ball) => sum + ball.runs + ball.extras,
            0
        );

        const actualBucket = getBucket(totalRuns);

        const predictedIndex = buckets.indexOf(prediction.bucket);
        const actualIndex = buckets.indexOf(actualBucket);

        let points = 0;

        if (predictedIndex === actualIndex) {
            points = 10;
        } else if (
            Math.abs(predictedIndex - actualIndex) === 1
        ) {
            points = 3;
        }

        prediction.points = points;
        prediction.scored = true;

        await prediction.save();
    }
};

// GET all matches
router.get("/", async (req, res) => {
    try {
        const matches = await Match.find().sort({
            createdAt: -1
        });

        res.status(200).json(matches);

    } catch (err) {
        console.error(err.message);

        res.status(500).json({
            message: "Failed to fetch matches"
        });
    }
});

// GET balls after sequence number
router.get("/:id/balls", async (req, res) => {
    try {
        const since = Math.max(
            0,
            Number(req.query.since) || 0
        );

        const balls = await Ball.find({
            matchId: req.params.id,
            seq: { $gt: since }
        }).sort({ seq: 1 });

        res.status(200).json({ balls });

    } catch (err) {
        console.error(err.message);

        res.status(500).json({
            message: "Failed to fetch balls"
        });
    }
});

// CREATE match - Admin only
router.post(
    "/",
    verifyToken,
    authorizeRoles("admin"),
    async (req, res) => {
        try {
            const { matchId, team1, team2 } = req.body;

            if (!matchId || !team1 || !team2) {
                return res.status(400).json({
                    message: "matchId, team1 and team2 are required"
                });
            }

            const existingMatch = await Match.findOne({ matchId });

            if (existingMatch) {
                return res.status(409).json({
                    message: "Match already exists"
                });
            }

            const match = await Match.create({
                matchId,
                team1,
                team2,
                status: "upcoming"
            });

            res.status(201).json({
                message: "Match created successfully",
                match
            });

        } catch (err) {
            console.error(err.message);

            res.status(500).json({
                message: "Failed to create match"
            });
        }
    }
);

// SUBMIT prediction - Fan only
router.post(
    "/:id/predictions",
    verifyToken,
    authorizeRoles("fan"),
    async (req, res) => {
        try {
            const { innings, bucket } = req.body;

            const userId = req.user.id || req.user._id;

            if (
                !Number.isInteger(innings) ||
                !buckets.includes(bucket)
            ) {
                return res.status(400).json({
                    message: "Invalid prediction data"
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

            if (match.status !== "live") {
                return res.status(400).json({
                    message: "Match is not live"
                });
            }

            if (innings !== match.currentInnings) {
                return res.status(400).json({
                    message: "Invalid innings"
                });
            }

            const currentOverIndex = Math.floor(
                match.legalBalls / 6
            );

            const currentOverStarted = await Ball.exists({
                matchId: req.params.id,
                innings,
                over: currentOverIndex
            });

            const targetOver = currentOverStarted
                ? currentOverIndex + 1
                : currentOverIndex;

            const targetOverStarted = await Ball.exists({
                matchId: req.params.id,
                innings,
                over: targetOver
            });

            if (targetOverStarted) {
                return res.status(409).json({
                    message: "Prediction is locked for this over"
                });
            }

            const prediction = await Prediction.create({
                matchId: req.params.id,
                userId,
                innings,
                over: targetOver,
                bucket
            });

            res.status(201).json({
                message: "Prediction submitted successfully",
                targetOver: targetOver + 1,
                bucket,
                prediction
            });

        } catch (err) {
            if (err.code === 11000) {
                return res.status(409).json({
                    message: "You have already predicted this over"
                });
            }

            console.error(err.message);

            res.status(500).json({
                message: "Failed to submit prediction"
            });
        }
    }
);

// GET leaderboard
router.get("/:id/leaderboard", async (req, res) => {
    try {
        const match = await Match.findOne({
            matchId: req.params.id
        });

        if (!match) {
            return res.status(404).json({
                message: "Match not found"
            });
        }

        // Calculate points for completed overs
        await scoreCompletedOvers(req.params.id, match);

        const predictions = await Prediction.find({
            matchId: req.params.id
        }).populate("userId", "name");

        const scores = {};

        for (const prediction of predictions) {
            if (!prediction.userId) continue;

            const userId = prediction.userId._id.toString();

            if (!scores[userId]) {
                scores[userId] = {
                    userId,
                    name: prediction.userId.name,
                    points: 0
                };
            }

            scores[userId].points += prediction.points;
        }

        const leaderboard = Object.values(scores)
            .sort((a, b) => b.points - a.points)
            .map((user, index) => ({
                rank: index + 1,
                ...user
            }));

        res.status(200).json({
            leaderboard
        });

    } catch (err) {
        console.error(err.message);

        res.status(500).json({
            message: "Failed to fetch leaderboard"
        });
    }
});

module.exports = router;
