
const templates = {
    0: [
        "A dot ball. No runs added.",
        "Good delivery. The batter finds no runs.",
        "The fielding side keeps things tight.",
        "No run from that delivery.",
        "A quiet ball. Score remains unchanged."
    ],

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

    3: [
        "Excellent running. Three runs added.",
        "They run hard and collect three.",
        "Good placement brings three runs.",
        "Three runs taken with quick running."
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
        "FOUR! That is well played."
    ],

    6: [
        "SIX! A maximum from that delivery.",
        "Huge hit! The ball sails over the boundary.",
        "SIX! Incredible power from the batter.",
        "A massive six. The crowd is on its feet!",
        "Straight into the stands. Six runs!",
        "What a hit! That's a maximum."
    ],

    wicket: [
        "WICKET! The batting side loses a wicket.",
        "OUT! A breakthrough for the bowling side.",
        "The batter is dismissed. A big moment in the match.",
        "WICKET! The fielding side celebrates.",
        "A crucial breakthrough for the bowling team."
    ],

    extra: [
        "An extra run added to the scoreboard.",
        "The batting side benefits from an extra.",
        "An additional run goes to the batting team."
    ]
};

const recentTemplates = {};

const selectTemplate = (category) => {
    const options = templates[category];

    if (!options || options.length === 0) {
        return "The match continues.";
    }

    if (!recentTemplates[category]) {
        recentTemplates[category] = [];
    }

    const recent = recentTemplates[category];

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

const generateCommentary = async (io, ball, scoreboard) => {
    try {
        const runs = Number(ball.runs || 0);
        const extras = Number(ball.extras || 0);

        let category;

        if (ball.isWicket) {
            category = "wicket";
        } else if (runs === 6 && extras === 0) {
            category = 6;
        } else if (runs === 4 && extras === 0) {
            category = 4;
        } else if (extras > 0) {
            category = "extra";
        } else {
            category = runs;
        }

        const commentary = selectTemplate(category);

        io.to(`match:${ball.matchId}`).emit("commentary", {
            type: "commentary",
            seq: ball.seq,
            innings: ball.innings,
            over: ball.over,
            ball: ball.ball,
            commentary
        });

        console.log(
            `Local commentary generated for ball ${ball.seq}: ${scoreboard.totalRuns}/${scoreboard.wickets}`
        );

    } catch (error) {
        console.error(
            `Commentary error for ball ${ball.seq}:`,
            error.message
        );
    }
};

module.exports = generateCommentary;
