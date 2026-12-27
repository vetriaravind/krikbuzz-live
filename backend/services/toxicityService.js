
let classifierPromise = null;

const MODEL_NAME = "Xenova/toxic-bert";

const TOXIC_LABELS = new Set([
    "toxic",
    "severe_toxic",
    "obscene",
    "threat",
    "insult",
    "identity_hate"
]);

const TOXICITY_THRESHOLD = 0.70;

const getClassifier = async () => {
    if (!classifierPromise) {
        classifierPromise = (async () => {
            const { pipeline, env } = await import(
                "@huggingface/transformers"
            );

            env.allowLocalModels = false;
            env.useBrowserCache = false;

            console.log("Loading quantized local toxicity model...");

            const model = await pipeline(
                "text-classification",
                MODEL_NAME,
                {
                    dtype: "q8"
                }
            );

            console.log("Quantized toxicity model loaded");

            return model;
        })().catch((error) => {
            classifierPromise = null;
            throw error;
        });
    }

    return classifierPromise;
};

const classifyMessage = async (message) => {
    if (
        typeof message !== "string" ||
        !message.trim()
    ) {
        throw new Error("Invalid message");
    }

    const cleanText = message
        .normalize("NFKC")
        .replace(/\s+/g, " ")
        .trim();

    const classifier = await getClassifier();

    const results = await classifier(cleanText, {
        top_k: null
    });

    if (!Array.isArray(results) || results.length === 0) {
        throw new Error("NLP model returned no classification");
    }

    const scores = {};

    for (const result of results) {
        const label = String(result.label || "").toLowerCase();

        if (TOXIC_LABELS.has(label)) {
            scores[label] = Number(result.score);
        }
    }

    if (Object.keys(scores).length === 0) {
        throw new Error("Unexpected NLP classification labels");
    }

    const toxicScore = scores.toxic || 0;

    const flagged = Object.entries(scores).some(
        ([label, score]) =>
            label !== "toxic" &&
            score >= TOXICITY_THRESHOLD
    );

    if (toxicScore >= TOXICITY_THRESHOLD || flagged) {
        return {
            category: "FLAGGED",
            scores,
            reason: "Toxicity detected by local NLP model"
        };
    }

    return {
        category: "SAFE",
        scores,
        reason: "No toxicity score exceeded the threshold"
    };
};

classifyMessage.initialize = async () => {
    await getClassifier();
    return true;
};

module.exports = classifyMessage;
