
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
    });

    if (balls.length === 0) return;

    const totalRuns = balls.reduce(
        (sum, ball) => sum + ball.runs + ball.extras,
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
        const predictedIndex = buckets.indexOf(prediction.bucket);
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
        `Over ${over + 1} scored. Actual runs: ${totalRuns}, bucket: ${actualBucket}`
    );
};

module.exports = scorePredictions;
