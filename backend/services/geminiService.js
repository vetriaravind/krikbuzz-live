
const { GoogleGenAI } = require("@google/genai");

const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY
});

// Shared limit: maximum 10 requests per minute
// Leaves some room under your observed 15 RPM quota.
const requestTimes = [];

const generateAIResponse = async (prompt) => {
    if (!process.env.GEMINI_API_KEY) {
        throw new Error("GEMINI_API_KEY is missing from .env");
    }

    const now = Date.now();

    while (
        requestTimes.length > 0 &&
        now - requestTimes[0] >= 60000
    ) {
        requestTimes.shift();
    }

    if (requestTimes.length >= 10) {
        const error = new Error(
            "Gemini request limit reached. Please try again shortly."
        );

        error.code = "LOCAL_RATE_LIMIT";
        throw error;
    }

    requestTimes.push(now);

    const response = await ai.models.generateContent({
        model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
        contents: prompt,
        config: {
            temperature: 0.2,
            maxOutputTokens: 200
        }
    });

    const result = response.text;

    if (!result) {
        throw new Error("Gemini returned an empty response");
    }

    return result.trim();
};

module.exports = generateAIResponse;
