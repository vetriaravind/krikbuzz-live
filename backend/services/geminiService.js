
const { GoogleGenAI } = require("@google/genai");

const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY
});

const generateAIResponse = async (prompt) => {
    if (!process.env.GEMINI_API_KEY) {
        throw new Error("GEMINI_API_KEY is missing");
    }

    if (!prompt || typeof prompt !== "string") {
        throw new Error("A valid prompt is required");
    }

    const response = await ai.models.generateContent({
        model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
        contents: prompt,
        config: {
            temperature: 0.2,
            maxOutputTokens: 512
        }
    });

    const result = response.text;

    if (typeof result !== "string" || !result.trim()) {
        throw new Error("Gemini returned an empty response");
    }

    return result.trim();
};

module.exports = generateAIResponse;
