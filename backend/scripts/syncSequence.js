require("dotenv").config();

const connectDB = require("../config/db");
const Match = require("../models/Match");
const Ball = require("../models/Ball");

const syncSequence = async () => {
    try {
        await connectDB();

        const match = await Match.findOne({
            matchId: "demo"
        });

        if (!match) {
            console.log("Demo match not found");
            return;
        }

        const latestBall = await Ball.findOne({
            matchId: "demo"
        })
            .sort({ seq: -1 })
            .select("seq")
            .lean();

        const latestSeq = latestBall
            ? latestBall.seq
            : 0;

        if (match.lastSeq < latestSeq) {
            match.lastSeq = latestSeq;
            await match.save();
        }

        console.log("Sequence synchronization completed");
        console.log("Match lastSeq:", match.lastSeq);
        console.log("Latest ball seq:", latestSeq);

    } catch (error) {
        console.error("Sequence sync failed:", error.message);
    } finally {
        process.exit();
    }
};

syncSequence();