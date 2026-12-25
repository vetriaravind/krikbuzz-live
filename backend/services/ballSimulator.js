
const Match = require("../models/Match");
const Ball = require("../models/Ball");
const scorePredictions = require("./scorePredictions");

const startBallSimulator = async (io) => {
    let match = await Match.findOne({ matchId: "demo" });

    if (!match) {
        match = await Match.create({
            matchId: "demo",
            team1: "India",
            team2: "Australia",
            status: "live"
        });
    }

    if (match.status === "completed") {
        console.log("Demo match is already completed");
        return;
    }

    match.status = "live";
    await match.save();

    console.log("Live ball simulator started");

    let isProcessing = false;

    const outcomes = [
        { runs: 0, isWicket: false, isLegal: true, extras: 0 },
        { runs: 0, isWicket: false, isLegal: true, extras: 0 },
        { runs: 1, isWicket: false, isLegal: true, extras: 0 },
        { runs: 1, isWicket: false, isLegal: true, extras: 0 },
        { runs: 1, isWicket: false, isLegal: true, extras: 0 },
        { runs: 2, isWicket: false, isLegal: true, extras: 0 },
        { runs: 2, isWicket: false, isLegal: true, extras: 0 },
        { runs: 3, isWicket: false, isLegal: true, extras: 0 },
        { runs: 4, isWicket: false, isLegal: true, extras: 0 },
        { runs: 4, isWicket: false, isLegal: true, extras: 0 },
        { runs: 6, isWicket: false, isLegal: true, extras: 0 },
        { runs: 0, isWicket: true, isLegal: true, extras: 0 },
        { runs: 0, isWicket: false, isLegal: false, extras: 1 }
    ];

    const timer = setInterval(async () => {
        if (isProcessing) return;

        isProcessing = true;

        try {
            const currentMatch = await Match.findOne({
                matchId: "demo"
            });

            if (!currentMatch || currentMatch.status !== "live") {
                clearInterval(timer);
                return;
            }

            if (
                currentMatch.legalBalls >= 120 ||
                currentMatch.wickets >= 10
            ) {
                currentMatch.status = "completed";
                await currentMatch.save();

                clearInterval(timer);
                console.log("Demo match completed");
                return;
            }

            const outcome = outcomes[
                Math.floor(Math.random() * outcomes.length)
            ];

            const seq = currentMatch.lastSeq + 1;
            const legalBallsBefore = currentMatch.legalBalls;

            const overIndex = Math.floor(legalBallsBefore / 6);

            const newBall = await Ball.create({
                matchId: "demo",
                seq,
                innings: currentMatch.currentInnings,
                over: overIndex,
                ball: (legalBallsBefore % 6) + 1,
                batsman: "Indian Batter",
                bowler: "Australian Bowler",
                runs: outcome.runs,
                extras: outcome.extras,
                isLegal: outcome.isLegal,
                isWicket: outcome.isWicket
            });

            currentMatch.totalRuns +=
                outcome.runs + outcome.extras;

            currentMatch.wickets += outcome.isWicket ? 1 : 0;

            currentMatch.legalBalls += outcome.isLegal ? 1 : 0;

            currentMatch.lastSeq = seq;

            currentMatch.currentOver = Math.floor(
                currentMatch.legalBalls / 6
            );

            if (
                currentMatch.legalBalls >= 120 ||
                currentMatch.wickets >= 10
            ) {
                currentMatch.status = "completed";
            }

            await currentMatch.save();

            // Send the new ball to connected fans
            const ballData = newBall.toObject();
            const room = "match:demo";

            const connectedSockets =
                io.sockets.adapter.rooms.get(room);

            if (connectedSockets) {
                for (const socketId of connectedSockets) {
                    const socket = io.sockets.sockets.get(socketId);

                    if (!socket) continue;

                    if (socket.data.replaying) {
                        socket.data.pendingBalls.push(ballData);
                    } else if (seq > (socket.data.lastSeq || 0)) {
                        socket.emit("ball", {
                            type: "ball",
                            ...ballData
                        });

                        socket.data.lastSeq = seq;
                    }
                }
            }

            console.log(
                `Ball ${seq}: ${currentMatch.totalRuns}/${currentMatch.wickets}`
            );

            // Score predictions after six legal balls
            const overCompleted =
                outcome.isLegal &&
                currentMatch.legalBalls > 0 &&
                currentMatch.legalBalls % 6 === 0;

            if (overCompleted) {
                try {
                    await scorePredictions(
                        "demo",
                        currentMatch.currentInnings,
                        overIndex
                    );

                    console.log(
                        `Predictions scored for over ${overIndex + 1}`
                    );

                } catch (scoreError) {
                    console.error(
                        "Prediction scoring error:",
                        scoreError.message
                    );
                }
            }

            if (currentMatch.status === "completed") {
                clearInterval(timer);
                console.log("Demo match completed");
            }

        } catch (err) {
            console.error("Simulator error:", err.message);

        } finally {
            isProcessing = false;
        }

    }, 3000);
};

module.exports = startBallSimulator;
