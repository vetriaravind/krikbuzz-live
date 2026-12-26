
const Groq = require("groq-sdk");

const generateGroqResponse = async (prompt) => {
    if (!process.env.GROQ_API_KEY) {
        throw new Error("GROQ_API_KEY is missing from .env");
    }

    if (!prompt || typeof prompt !== "string") {
        throw new Error("A valid prompt is required");
    }

    const groq = new Groq({
        apiKey: process.env.GROQ_API_KEY
    });

    const response = await groq.chat.completions.create({
        model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",

        messages: [
            {
                role: "system",
                content:
                    "You are a responsible AI assistant. Follow the user's task instructions accurately. Never invent facts."
            },
            {
                role: "user",
                content: prompt
            }
        ],

        temperature: 0.2,
        max_completion_tokens: 200
    });

    const result =
        response.choices?.[0]?.message?.content;

    if (!result || typeof result !== "string") {
        throw new Error("Groq returned an empty response");
    }

    return result.trim();
};

module.exports = generateGroqResponse;
