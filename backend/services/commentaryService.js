
const generateAIResponse = require("./aiProviderService");

const templates = {
    1: [
        "A quick single. One run added.",
        "Good running between the wickets for one.",
        "They rotate the strike with a single.",
        "Just a single to keep the scoreboard moving.",
        "Smart running. They take one.",
        "A comfortable single taken.",
        "One run added to the total.",
        "They pick up a quick single.",
        "Good placement and a single.",
        "Strike rotated with one run."
    ],

    2: [
        "Good running. They come back for two.",
        "Two runs added with smart running.",
        "They find the gap and collect two.",
        "Excellent running between the wickets.",
        "A well-placed shot brings two runs.",
        "They push hard and complete two.",
        "Two more runs added to the scoreboard.",
        "Good placement and quick running for two.",
        "They take a comfortable couple of runs.",
        "A productive shot brings two runs."
    ],

    4: [
        "FOUR! The ball races away to the boundary.",
        "Beautiful timing. That's four runs!",
        "A boundary! Excellent batting.",
        "FOUR! A superb shot from the batter.",
        "The ball reaches the boundary for four.",
        "Cracking shot. Four more runs!",
        "FOUR! The batting side gets a boundary.",
        "A lovely boundary to the scoreboard.",
        "Four runs added with a fine shot.",
        "FOUR! That is well played.",
        "A powerful shot finds the boundary.",
        "The batter collects a valuable four.",
        "FOUR! Excellent connection.",
        "A boundary brings excitement to the crowd.",
        "Well struck. That's another four.",
        "The fielders cannot stop that boundary.",
        "FOUR! A fantastic scoring shot.",
        "A clean hit sends the ball away for four.",
        "Four runs from that delivery.",
        "The scoreboard moves with a boundary."
    ]
};

const recentTemplates = {
    1: [],
    2: [],
    4: []
};

const selectTemplate = (runs) => {
    const options = templates[runs];

    if (!options) return null;

    const recent = recentTemplates[runs];

    const available = options.filter(
        item => !recent.includes(item)
    );

    const choices = available.length > 0
        ? available
        : options;

    const selected =
        choices[Math.floor(Math.random() * choices.length)];

    recent.push(selected);

    if (recent.length > 5) {
        recent.shift();
    }

    return selected;
};

const getFallbackCommentary = (ball) => {
    if (ball.isWicket) {
        return "WICKET! The batting side loses a wicket.";
    }

    if (Number(ball.runs) === 6) {
        return "SIX! A maximum from that delivery.";
    }

    return "An important moment in the match.";
};

const generateCommentary = async (io, ball, scoreboard) => {
    try {
        let commentary = null;

        const runs = Number(ball.runs || 0);
        const extras = Number(ball.extras || 0);

        // Local templates for normal scoring shots.
        if (
            ball.isLegal &&
            extras === 0 &&
            [1, 2, 4].includes(runs) &&
            !ball.isWicket
        ) {
            commentary = selectTemplate(runs);
        }

        // Gemini primary, Groq fallback for sixes and wickets.
        else if (
            ball.isWicket ||
            (runs === 6 && extras === 0)
        ) {
            try {
                const prompt = `
You are a professional cricket commentator.

Generate one exciting commentary sentence.

Use ONLY the supplied facts.
Never invent player actions, dismissal types or match statistics.
Keep the commentary under 25 words.

Runs: ${runs}
Extras: ${extras}
Wicket: ${Boolean(ball.isWicket)}
Batsman: ${ball.batsman || "Unknown"}
Bowler: ${ball.bowler || "Unknown"}
Innings: ${ball.innings}
Over: ${ball.over + 1}
Ball: ${ball.ball}
Score: ${scoreboard.totalRuns}/${scoreboard.wickets}

Return only the commentary sentence.
`;

                const result = await generateAIResponse(prompt);

                commentary = result.text;

                console.log(
                    `Commentary provider for ball ${ball.seq}: ${result.provider}`
                );

            } catch (aiError) {
                console.error(
                    "AI commentary unavailable:",
                    aiError.message
                );

                commentary = getFallbackCommentary(ball);
            }
        }

        // No commentary for ordinary dot balls or unsupported extras.
        if (!commentary) return;

        io.to(`match:${ball.matchId}`).emit("commentary", {
            type: "commentary",
            seq: ball.seq,
            innings: ball.innings,
            over: ball.over,
            ball: ball.ball,
            commentary
        });

        console.log(
            `Commentary generated for ball ${ball.seq}`
        );

    } catch (error) {
        console.error(
            `Commentary error for ball ${ball.seq}:`,
            error.message
        );
    }
};

module.exports = generateCommentary;
