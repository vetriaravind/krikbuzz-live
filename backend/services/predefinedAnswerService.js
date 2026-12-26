
const getPredefinedAnswer = (question, facts) => {
    const text = question
        .toLowerCase()
        .replace(/[?!.,]/g, " ")
        .replace(/\s+/g, " ")
        .trim();

    const unavailable =
        "Sorry, this information is not available in the match data.";

    const score = `${facts.totalRuns}/${facts.wickets}`;
    const overs = facts.overs;
    const runRate = facts.runRate;

    // Current score
    if (
        /\b(score|current score|total score|team score)\b/.test(text) ||
        /\bhow many runs\b/.test(text)
    ) {
        return `The current score is ${score} in ${overs} overs.`;
    }

    // Wickets
    if (
        /\b(wickets|wicket count)\b/.test(text) ||
        /\bhow many wickets\b/.test(text)
    ) {
        return `The team has lost ${facts.wickets} wickets.`;
    }

    // Overs
    if (
        /\b(overs|over count)\b/.test(text) ||
        /\bhow many overs\b/.test(text)
    ) {
        return `${overs} overs have been completed.`;
    }

    // Run rate
    if (
        /\b(run rate|current run rate|scoring rate)\b/.test(text)
    ) {
        return `The current run rate is ${runRate}.`;
    }

    // Match status
    if (
        /\b(match status|status of the match|is the match live)\b/.test(text)
    ) {
        return `The match status is ${facts.status}.`;
    }

    // Current innings
    if (
        /\b(current innings|which innings|innings number)\b/.test(text)
    ) {
        return `The match is currently in innings ${facts.currentInnings}.`;
    }

    // Team names
    if (
        /\b(which teams|teams playing|playing teams|team names)\b/.test(text)
    ) {
        if (!facts.team1 || !facts.team2) return unavailable;

        return `The teams are ${facts.team1} and ${facts.team2}.`;
    }

    // Last delivery
    if (
        /\b(last ball|previous ball|last delivery)\b/.test(text)
    ) {
        const lastBall = facts.recentBalls?.[
            facts.recentBalls.length - 1
        ];

        if (!lastBall) return unavailable;

        const runs =
            Number(lastBall.runs || 0) +
            Number(lastBall.extras || 0);

        return `The last recorded delivery was ${runs} run(s)${
            lastBall.wicket ? " and a wicket" : ""
        }.`;
    }

    // Last over runs
    if (
        /\b(last over|previous over)\b/.test(text) &&
        /\b(runs|score|scored)\b/.test(text)
    ) {
        const lastBall = facts.recentBalls?.[
            facts.recentBalls.length - 1
        ];

        if (!lastBall) return unavailable;

        const lastOver = lastBall.over;
        const lastInnings = lastBall.innings;

        const overBalls = facts.recentBalls.filter(
            ball =>
                ball.over === lastOver &&
                ball.innings === lastInnings
        );

        if (overBalls.length === 0) return unavailable;

        const runs = overBalls.reduce(
            (sum, ball) =>
                sum +
                Number(ball.runs || 0) +
                Number(ball.extras || 0),
            0
        );

        return `The recorded deliveries in the latest over have produced ${runs} runs so far.`;
    }

    return null;
};

module.exports = getPredefinedAnswer;
