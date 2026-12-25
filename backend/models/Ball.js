
const mongoose = require("mongoose");

const ballSchema = new mongoose.Schema({
    matchId: {
        type: String,
        required: true,
        index: true
    },
    seq: {
        type: Number,
        required: true
    },
    innings: {
        type: Number,
        required: true
    },
    over: {
        type: Number,
        required: true
    },
    ball: {
        type: Number,
        required: true
    },
    batsman: {
        type: String,
        default: "Batter"
    },
    bowler: {
        type: String,
        default: "Bowler"
    },
    runs: {
        type: Number,
        default: 0
    },
    extras: {
        type: Number,
        default: 0
    },
    isLegal: {
        type: Boolean,
        default: true
    },
    isWicket: {
        type: Boolean,
        default: false
    },
    commentary: {
        type: String,
        default: ""
    }
}, { timestamps: true });

ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });

module.exports = mongoose.model("Ball", ballSchema);
