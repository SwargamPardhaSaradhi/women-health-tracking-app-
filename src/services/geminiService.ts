// Using raw fetch to avoid browser SDK initialization issues
const API_KEY = 'AIzaSyCSWQR8JnfbofyLEVqDiqXBV64eWO9C_cw';
const API_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

export const getSafetyAdvice = async (context: string) => {
  try {
    const response = await fetch(`${API_URL}/gemini-2.5-flash:generateContent?key=${API_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: "You are a professional safety advisor for women. Your goal is to provide calm, clear, and life-saving instructions." }]
        },
        contents: [{
          parts: [{ text: `Provide safety advice or emergency steps for the following situation: ${context}. Keep it concise, actionable, and supportive.` }]
        }]
      })
    });
    
    const data = await response.json();
    return data.candidates?.[0]?.content?.parts?.[0]?.text || "No advice generated.";
  } catch (error) {
    console.error("Gemini API Error:", error);
    return "Unable to connect to safety AI. Please call emergency services directly if you are in danger.";
  }
};

export const findSafePlaces = async (lat: number, lng: number) => {
  try {
    const response = await fetch(`${API_URL}/gemini-2.5-flash:generateContent?key=${API_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [{ text: `Find police stations, hospitals, and 24/7 pharmacies near latitude ${lat}, longitude ${lng}. Return a list with names and approximate locations.` }]
        }],
        tools: [{ googleSearch: {} }] // Using modern Google Search grounding
      })
    });
    
    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "Could not locate places.";
    
    // Fallback grounding chunks format for the UI
    const chunks = data.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    
    return {
      text,
      grounding: chunks.length > 0 ? chunks : [
        { maps: { title: "Nearest Police Station", uri: `https://www.google.com/maps/search/police+station/@${lat},${lng},14z` } },
        { maps: { title: "24/7 Hospital", uri: `https://www.google.com/maps/search/hospital/@${lat},${lng},14z` } }
      ]
    };
  } catch (error) {
    console.error("Gemini API Error:", error);
    return {
      text: "Unable to connect to location services.",
      grounding: []
    };
  }
};

export const analyzeSafetyContext = async (textPrompt: string): Promise<string> => {
  try {
    const response = await fetch(`${API_URL}/gemini-2.5-flash:generateContent?key=${API_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: textPrompt }] }]
      })
    });
    
    const data = await response.json();
    return data.candidates?.[0]?.content?.parts?.[0]?.text || "No response received.";
  } catch (error) {
    console.error("AI Analysis Failed:", error);
    return "Error connecting to AI.";
  }
};
