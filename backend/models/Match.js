
const mongoose = require("mongoose");

const matchSchema = new mongoose.Schema(
    {
        matchId: {
            type: String,
            required: true,
            unique: true
        },

        team1: {
            type: String,
            required: true
        },

        team2: {
            type: String,
            required: true
        },

        tossWinner: {
            type: String,
            default: null
        },

        tossDecision: {
            type: String,
            enum: ["bat", "bowl"],
            default: null
        },

        battingFirst: {
            type: String,
            default: null
        },

        status: {
            type: String,
            enum: ["upcoming", "live", "completed"],
            default: "upcoming"
        },

        totalRuns: {
            type: Number,
            default: 0
        },

        wickets: {
            type: Number,
            default: 0
        },

        legalBalls: {
            type: Number,
            default: 0
        },

        currentInnings: {
            type: Number,
            default: 1
        },

        currentOver: {
            type: Number,
            default: 0
        },

        lastSeq: {
            type: Number,
            default: 0
        }
    },
    {
        timestamps: true
    }
);

module.exports = mongoose.model("Match", matchSchema);
