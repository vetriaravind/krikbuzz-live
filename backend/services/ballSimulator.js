const Match = require("../models/Match");
const Ball = require("../models/Ball");

const scorePredictions = require("./scorePredictions");
const generateCommentary = require("./commentaryService");

const getBattingTeam = (match, innings) => {
    if (innings % 2 === 1) {
        return match.battingFirst;
    }

    return match.battingFirst === match.team1
        ? match.team2
        : match.team1;
};

const startBallSimulator = async (io) => {
    let match = await Match.findOne({ matchId: "demo" });

    if (!match) {
        const team1 = "India";
        const team2 = "Australia";

        const tossWinner =
            Math.random() < 0.5 ? team1 : team2;

        const tossDecision =
            Math.random() < 0.5 ? "bat" : "bowl";

        const battingFirst =
            tossDecision === "bat"
                ? tossWinner
                : tossWinner === team1
                    ? team2
                    : team1;

        match = await Match.create({
            matchId: "demo",
            team1,
            team2,
            tossWinner,
            tossDecision,
            battingFirst,
            status: "live",
            currentInnings: 1,
            lastSeq: 0
        });

        console.log(
            `Toss: ${tossWinner} won the toss and chose to ${tossDecision}`
        );

        console.log(`${battingFirst} will bat first`);
    }

    if (
        !match.tossWinner ||
        !match.tossDecision ||
        !match.battingFirst
    ) {
        match.tossWinner = match.team1;
        match.tossDecision = "bat";
        match.battingFirst = match.team1;

        await match.save();

        console.log("Existing match toss initialized");
    }

    // Synchronize sequence counter with the latest saved ball.
    const latestBall = await Ball.findOne({
        matchId: "demo"
    })
        .sort({ seq: -1 })
        .select("seq")
        .lean();

    const latestSeq = latestBall
        ? Number(latestBall.seq)
        : 0;

    await Match.updateOne(
        { matchId: "demo" },
        {
            $max: {
                lastSeq: latestSeq
            }
        }
    );

    match = await Match.findOne({ matchId: "demo" });

    console.log(
        `Sequence synchronized. Latest saved ball: ${latestSeq}, Match counter: ${match.lastSeq}`
    );

    if (match.status === "completed") {
        match.currentInnings = (match.currentInnings || 1) + 1;
        match.totalRuns = 0;
        match.wickets = 0;
        match.legalBalls = 0;
        match.currentOver = 0;
        match.status = "live";

        await match.save();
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
            let currentMatch = await Match.findOne({
                matchId: "demo"
            });

            if (!currentMatch) {
                console.error("Demo match not found");
                return;
            }

            // Check the latest saved ball again before reserving a sequence.
            const latestSavedBall = await Ball.findOne({
                matchId: "demo"
            })
                .sort({ seq: -1 })
                .select("seq")
                .lean();

            const latestSavedSeq = latestSavedBall
                ? Number(latestSavedBall.seq)
                : 0;

            await Match.updateOne(
                { matchId: "demo" },
                {
                    $max: {
                        lastSeq: latestSavedSeq
                    }
                }
            );

            // Start a new innings after 20 overs or 10 wickets.
            if (
                currentMatch.legalBalls >= 120 ||
                currentMatch.wickets >= 10
            ) {
                const previousOver = Math.floor(
                    Math.max(0, currentMatch.legalBalls - 1) / 6
                );

                try {
                    await scorePredictions(
                        "demo",
                        currentMatch.currentInnings,
                        previousOver
                    );
                } catch (error) {
                    console.error(
                        "Final over scoring error:",
                        error.message
                    );
                }

                currentMatch.currentInnings += 1;
                currentMatch.totalRuns = 0;
                currentMatch.wickets = 0;
                currentMatch.legalBalls = 0;
                currentMatch.currentOver = 0;
                currentMatch.status = "live";

                await currentMatch.save();

                console.log(
                    `Starting innings ${currentMatch.currentInnings}`
                );

                return;
            }

            const outcome = outcomes[
                Math.floor(Math.random() * outcomes.length)
            ];

            // Atomically reserve the next sequence number.
            const reservedMatch = await Match.findOneAndUpdate(
                { matchId: "demo" },
                {
                    $inc: {
                        lastSeq: 1
                    }
                },
                {
                    new: true
                }
            );

            if (!reservedMatch) {
                throw new Error("Could not reserve ball sequence");
            }

            const seq = reservedMatch.lastSeq;

            currentMatch.lastSeq = seq;

            const legalBallsBefore = currentMatch.legalBalls;
            const overIndex = Math.floor(legalBallsBefore / 6);

            const battingTeam = getBattingTeam(
                currentMatch,
                currentMatch.currentInnings
            );

            const bowlingTeam =
                battingTeam === currentMatch.team1
                    ? currentMatch.team2
                    : currentMatch.team1;

            const newBall = await Ball.create({
                matchId: "demo",
                seq,
                innings: currentMatch.currentInnings,
                over: overIndex,
                ball: (legalBallsBefore % 6) + 1,

                batsman: `${battingTeam} Batter`,
                bowler: `${bowlingTeam} Bowler`,

                runs: outcome.runs,
                extras: outcome.extras,
                isLegal: outcome.isLegal,
                isWicket: outcome.isWicket
            });

            // Update scoreboard.
            currentMatch.totalRuns +=
                outcome.runs + outcome.extras;

            currentMatch.wickets += outcome.isWicket ? 1 : 0;
            currentMatch.legalBalls += outcome.isLegal ? 1 : 0;

            currentMatch.currentOver = Math.floor(
                currentMatch.legalBalls / 6
            );

            await currentMatch.save();

            const ballData = newBall.toObject();

            const runRate = currentMatch.legalBalls > 0
                ? Number(
                    (
                        currentMatch.totalRuns /
                        (currentMatch.legalBalls / 6)
                    ).toFixed(2)
                )
                : 0;

            const liveEvent = {
                type: "ball",
                ...ballData,

                totalRuns: currentMatch.totalRuns,
                wickets: currentMatch.wickets,
                legalBalls: currentMatch.legalBalls,

                currentInnings: currentMatch.currentInnings,
                innings: currentMatch.currentInnings,
                currentOver: currentMatch.currentOver,

                runRate,

                team1: currentMatch.team1,
                team2: currentMatch.team2,

                tossWinner: currentMatch.tossWinner,
                tossDecision: currentMatch.tossDecision,
                battingFirst: currentMatch.battingFirst,

                battingTeam
            };

            const room = "match:demo";

            const connectedSockets =
                io.sockets.adapter.rooms.get(room);

            if (connectedSockets) {
                for (const socketId of connectedSockets) {
                    const socket = io.sockets.sockets.get(socketId);

                    if (!socket) continue;

                    if (socket.data.replaying) {
                        socket.data.pendingBalls =
                            socket.data.pendingBalls || [];

                        socket.data.pendingBalls.push(liveEvent);
                    } else if (seq > (socket.data.lastSeq || 0)) {
                        socket.emit("ball", liveEvent);
                        socket.data.lastSeq = seq;
                    }
                }
            }

            console.log(
                `Innings ${currentMatch.currentInnings} | Ball ${seq}: ` +
                `${currentMatch.totalRuns}/${currentMatch.wickets} | ` +
                `Batting: ${battingTeam}`
            );

            // AI commentary runs independently.
            generateCommentary(
                io,
                ballData,
                {
                    totalRuns: currentMatch.totalRuns,
                    wickets: currentMatch.wickets,
                    legalBalls: currentMatch.legalBalls
                }
            ).catch((error) => {
                console.error(
                    "Commentary generation error:",
                    error.message
                );
            });

            // Score predictions after a completed over.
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
                } catch (error) {
                    console.error(
                        "Prediction scoring error:",
                        error.message
                    );
                }
            }

        } catch (err) {
            console.error("Simulator error:", err.message);
        } finally {
            isProcessing = false;
        }

    }, 3000);

    return timer;
};

module.exports = startBallSimulator;