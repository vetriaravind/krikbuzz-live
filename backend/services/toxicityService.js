
let classifierPromise = null;

const MODEL_NAME = "Xenova/toxic-bert";
const CLASSIFICATION_TIMEOUT = 12000;

const getClassifier = async () => {
    if (!classifierPromise) {
        classifierPromise = (async () => {
            const { pipeline } = await import("@huggingface/transformers");

            return pipeline("text-classification", MODEL_NAME);
        })().catch((error) => {
            classifierPromise = null;
            throw error;
        });
    }

    return classifierPromise;
};

const withTimeout = (promise, timeout, message) => {
    return Promise.race([
        promise,
        new Promise((_, reject) => {
            setTimeout(() => reject(new Error(message)), timeout);
        })
    ]);
};

const classifyMessage = async (message) => {
    if (typeof message !== "string" || !message.trim()) {
        throw new Error("Invalid message for moderation");
    }

    const classifier = await withTimeout(
        getClassifier(),
        CLASSIFICATION_TIMEOUT,
        "Toxicity model initialization timed out"
    );

    const results = await withTimeout(
        classifier(message.trim(), { top_k: null }),
        CLASSIFICATION_TIMEOUT,
        "Toxicity classification timed out"
    );

    const scores = {};

    for (const result of results) {
        scores[String(result.label).toLowerCase()] =
            Number(result.score) || 0;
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
        if (
            highRiskThresholds[label] !== undefined &&
            score >= highRiskThresholds[label]
        ) {
            highRisk = true;
        } else if (
            uncertainThresholds[label] !== undefined &&
            score >= uncertainThresholds[label]
        ) {
            uncertain = true;
        }
    }

    if (highRisk) {
        return { category: "FLAGGED", scores };
    }

    if (uncertain) {
        return { category: "UNCERTAIN", scores };
    }

    return { category: "SAFE", scores };
};

module.exports = classifyMessage;
