
const Ball = require("../models/Ball");
const Prediction = require("../models/Prediction");

const getBucket = (runs) => {
    if (runs <= 5) return "0-5";
    if (runs <= 10) return "6-10";
    return "11+";
};

const scorePredictions = async (matchId, innings, over) => {
    const balls = await Ball.find({
        matchId,
        innings,
        over
    }).sort({ seq: 1 });

    const legalBalls = balls.filter(
        (ball) => ball.isLegal
    ).length;

    if (legalBalls < 6) return;

    const totalRuns = balls.reduce(
        (sum, ball) =>
            sum +
            Number(ball.runs || 0) +
            Number(ball.extras || 0),
        0
    );

    const actualBucket = getBucket(totalRuns);
    const buckets = ["0-5", "6-10", "11+"];

    const predictions = await Prediction.find({
        matchId,
        innings,
        over,
        scored: false
    });

    for (const prediction of predictions) {
        const predictedIndex = buckets.indexOf(
            prediction.bucket
        );

        const actualIndex = buckets.indexOf(actualBucket);

        const difference = Math.abs(
            predictedIndex - actualIndex
        );

        prediction.points =
            difference === 0 ? 10 :
            difference === 1 ? 3 : 0;

        prediction.scored = true;

        await prediction.save();
    }

    console.log(
        `Over ${over + 1} scored. Runs: ${totalRuns}, bucket: ${actualBucket}`
    );
};

module.exports = scorePredictions;
