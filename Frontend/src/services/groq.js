const GROQ_API_KEY = process.env.REACT_APP_GROQ_API_KEY || "";
const API_URL = "https://api.groq.com/openai/v1/chat/completions";

export const fetchGroqResponse = async (messages) => {
    try {
        const response = await fetch(API_URL, {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${GROQ_API_KEY}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                model: "llama-3.1-8b-instant",
                messages: [
                    { 
                        role: "system", 
                        content: "You are JARVIS, a highly advanced, intelligent, and concise AI assistant. Keep your responses brief, futuristic, and helpful. Do not use markdown formatting like bold or italics as you are speaking through a raw terminal interface." 
                    },
                    ...messages
                ],
                temperature: 0.7,
                max_tokens: 1024,
            })
        });

        if (!response.ok) {
            throw new Error(`Groq API error: ${response.status}`);
        }

        const data = await response.json();
        return data.choices[0].message.content;
    } catch (error) {
        console.error("Error communicating with Groq:", error);
        return "ERROR: UNABLE TO CONTACT N.E.X.U.S. MAINFRAME.";
    }
};
