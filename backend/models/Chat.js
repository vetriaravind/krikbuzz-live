
const mongoose = require("mongoose");

const chatSchema = new mongoose.Schema(
    {
        matchId: {
            type: String,
            required: true,
            index: true
        },
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        name: {
            type: String,
            required: true
        },
        text: {
            type: String,
            required: true,
            trim: true,
            maxlength: 300
        },
        isModerated: {
            type: Boolean,
            default: true
        }
    },
    {
        timestamps: true
    }
);

module.exports = mongoose.model("Chat", chatSchema);
