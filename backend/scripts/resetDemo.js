
require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");

const Match = require("../models/Match");
const Ball = require("../models/Ball");
const Prediction = require("../models/Prediction");

const resetDemo = async () => {
    try {
        await connectDB();

        console.log("Starting demo match reset...");

        const deletedBalls = await Ball.deleteMany({
            matchId: "demo"
        });

        const deletedPredictions = await Prediction.deleteMany({
            matchId: "demo"
        });

        const deletedMatch = await Match.deleteOne({
            matchId: "demo"
        });

        console.log("Demo match reset successfully!");
        console.log("Deleted balls:", deletedBalls.deletedCount);
        console.log("Deleted predictions:", deletedPredictions.deletedCount);
        console.log("Deleted matches:", deletedMatch.deletedCount);

    } catch (err) {
        console.error("Reset failed:", err.message);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
        console.log("MongoDB connection closed.");
    }
};

resetDemo();
