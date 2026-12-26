
let classifierPromise = null;

const MODEL_NAME = "Xenova/toxic-bert";

const getClassifier = async () => {
    if (!classifierPromise) {
        classifierPromise = (async () => {
            const { pipeline } = await import("@huggingface/transformers");

            return await pipeline(
                "text-classification",
                MODEL_NAME
            );
        })().catch((error) => {
            classifierPromise = null;
            throw error;
        });
    }

    return classifierPromise;
};

const classifyMessage = async (message) => {
    const classifier = await getClassifier();

    const results = await classifier(message, {
        top_k: null
    });

    const scores = {};

    for (const result of results) {
        scores[result.label.toLowerCase()] = result.score;
    }

    const highRiskThresholds = {
        threat: 0.65,
        identity_hate: 0.65,
        severe_toxic: 0.65,
        obscene: 0.75,
        insult: 0.80,
        toxic: 0.90
    };

    const uncertainThresholds = {
        threat: 0.20,
        identity_hate: 0.20,
        severe_toxic: 0.20,
        obscene: 0.30,
        insult: 0.35,
        toxic: 0.35
    };

    let highRisk = false;
    let uncertain = false;

    for (const [label, score] of Object.entries(scores)) {
        if (score >= highRiskThresholds[label]) {
            highRisk = true;
        } else if (score >= uncertainThresholds[label]) {
            uncertain = true;
        }
    }

    if (highRisk) {
        return {
            category: "FLAGGED",
            scores
        };
    }

    if (uncertain) {
        return {
            category: "UNCERTAIN",
            scores
        };
    }

    return {
        category: "SAFE",
        scores
    };
};

module.exports = classifyMessage;
