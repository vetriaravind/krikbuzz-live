
const Groq = require("groq-sdk");

const generateGroqResponse = async (prompt) => {
    if (!process.env.GROQ_API_KEY) {
        throw new Error("GROQ_API_KEY is missing");
    }

    if (!prompt || typeof prompt !== "string") {
        throw new Error("A valid prompt is required");
    }

    const groq = new Groq({
        apiKey: process.env.GROQ_API_KEY,
        timeout: 10000,
        maxRetries: 0
    });

    const response = await groq.chat.completions.create({
        model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
        messages: [
            {
                role: "system",
                content: "Follow the user's instructions. Return concise, accurate responses."
            },
            {
                role: "user",
                content: prompt
            }
        ],
        temperature: 0,
        max_completion_tokens: 100
    });

    const result = response.choices?.[0]?.message?.content;

    if (typeof result !== "string" || !result.trim()) {
        throw new Error("Groq returned an empty response");
    }

    return result.trim();
};

module.exports = generateGroqResponse;
