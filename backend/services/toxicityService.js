
const blockedPatterns = [
    /\b(kill yourself|go die|i will kill you)\b/i,
    /\b(nigger|faggot)\b/i,
    /\b(fuck you|motherfucker|son of a bitch)\b/i,
    /\b(rape threat|sexual assault threat)\b/i
];

const suspiciousPatterns = [
    /\b(threaten|threatening|terrorist|bomb threat)\b/i,
    /\b(hate speech|racial slur)\b/i
];

const classifyMessage = async (message) => {
    if (typeof message !== "string" || !message.trim()) {
        throw new Error("Invalid message");
    }

    const cleanText = message.trim();

    for (const pattern of blockedPatterns) {
        if (pattern.test(cleanText)) {
            return {
                category: "FLAGGED",
                scores: {},
                reason: "Potentially abusive content"
            };
        }
    }

    for (const pattern of suspiciousPatterns) {
        if (pattern.test(cleanText)) {
            return {
                category: "UNCERTAIN",
                scores: {},
                reason: "Needs review"
            };
        }
    }

    return {
        category: "SAFE",
        scores: {},
        reason: "No blocked patterns detected"
    };
};

module.exports = classifyMessage;
