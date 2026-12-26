
const generateGeminiResponse = require("./geminiService");
const generateGroqResponse = require("./groqService");

let geminiCooldownUntil = 0;

const DEFAULT_COOLDOWN_MS = 60 * 1000;
const MAX_COOLDOWN_MS = 30 * 60 * 1000;

const getRetryDelay = (error) => {
    const message = String(error?.message || "");

    // Gemini may provide retryDelay in seconds.
    const secondsMatch = message.match(
        /retry(?:Delay)?["\s:=]+(\d+(?:\.\d+)?)s/i
    );

    if (secondsMatch) {
        return Math.min(
            Number(secondsMatch[1]) * 1000,
            MAX_COOLDOWN_MS
        );
    }

    // Also handle messages such as "retry in 18m 30s".
    const minutesMatch = message.match(
        /retry in\s*(\d+(?:\.\d+)?)\s*m/i
    );

    const secondsOnlyMatch = message.match(
        /retry in\s*(\d+(?:\.\d+)?)\s*s/i
    );

    if (minutesMatch || secondsOnlyMatch) {
        const minutes = minutesMatch
            ? Number(minutesMatch[1])
            : 0;

        const seconds = secondsOnlyMatch
            ? Number(secondsOnlyMatch[1])
            : 0;

        return Math.min(
            (minutes * 60 + seconds) * 1000,
            MAX_COOLDOWN_MS
        );
    }

    return DEFAULT_COOLDOWN_MS;
};

const setGeminiCooldown = (error) => {
    const delay = getRetryDelay(error);

    geminiCooldownUntil = Date.now() + delay;

    console.warn(
        `Gemini unavailable. Groq fallback active for approximately ${Math.ceil(delay / 1000)} seconds.`
    );
};

const generateAIResponse = async (prompt) => {
    let geminiError = null;

    // Try Gemini first when it is available.
    if (Date.now() >= geminiCooldownUntil) {
        try {
            const result = await generateGeminiResponse(prompt);

            geminiCooldownUntil = 0;

            console.log("AI provider used: Gemini");

            return {
                text: result,
                provider: "gemini"
            };

        } catch (error) {
            geminiError = error;

            console.error(
                "Gemini failed:",
                error.message
            );

            setGeminiCooldown(error);
        }
    } else {
        console.log("Gemini is cooling down. Using Groq.");
    }

    // Use Groq when Gemini fails or is cooling down.
    try {
        const result = await generateGroqResponse(prompt);

        console.log("AI provider used: Groq");

        return {
            text: result,
            provider: "groq"
        };

    } catch (groqError) {
        console.error(
            "Groq also failed:",
            groqError.message
        );

        const error = new Error(
            `Both AI providers are unavailable. Gemini: ${geminiError?.message || "Cooling down"}. Groq: ${groqError.message}`
        );

        error.code = "AI_PROVIDERS_UNAVAILABLE";

        throw error;
    }
};

module.exports = generateAIResponse;
