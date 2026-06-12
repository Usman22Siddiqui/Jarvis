import React, { useState, useEffect, useRef, useCallback } from 'react'
import './App.css'
import Navbar from './component/Navbar'
import PlasmaBlob from './component/blob'
import Terminal from './component/Terminal'

function App() {
  const [blobColor, setBlobColor] = useState('#0084ff');
  const [blobSize, setBlobSize] = useState(350);
  const [isDragMode, setIsDragMode] = useState(false);
  const [blobPos, setBlobPos] = useState({ 
    top: (window.innerHeight - 350) / 2, 
    left: 20 
  });
  
  const [messages, setMessages] = useState([]);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isAutomating, setIsAutomating] = useState(false);

  const blobRef = useRef(null);

  // Pick a good voice once on mount
  const selectedVoiceRef = useRef(null);
  useEffect(() => {
    const pickVoice = () => {
      const voices = window.speechSynthesis.getVoices();
      // Prefer a deep male English voice
      const preferred = [
        'Microsoft David',
        'Google UK English Male',
        'Daniel',
        'Alex',
        'Microsoft Mark',
        'Google US English',
      ];
      for (const name of preferred) {
        const found = voices.find(v => v.name.includes(name) && v.lang.startsWith('en'));
        if (found) { selectedVoiceRef.current = found; return; }
      }
      // Fallback to any English voice
      const anyEn = voices.find(v => v.lang.startsWith('en'));
      if (anyEn) selectedVoiceRef.current = anyEn;
    };
    pickVoice();
    window.speechSynthesis.onvoiceschanged = pickVoice;
  }, []);

  const speakText = useCallback((text) => {
    // Cancel any ongoing speech
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.05;
    utterance.pitch = 0.9;
    utterance.volume = 1.0;
    if (selectedVoiceRef.current) utterance.voice = selectedVoiceRef.current;

    // Chrome bug workaround: onend sometimes never fires.
    // We use a polling watchdog + safety timeout to guarantee isSpeaking resets.
    let watchdog = null;
    let safetyTimeout = null;
    let resumeInterval = null;

    const cleanup = () => {
      if (watchdog) { clearInterval(watchdog); watchdog = null; }
      if (safetyTimeout) { clearTimeout(safetyTimeout); safetyTimeout = null; }
      if (resumeInterval) { clearInterval(resumeInterval); resumeInterval = null; }
      setIsSpeaking(false);
    };

    utterance.onstart = () => {
      setIsSpeaking(true);

      // Chrome pause bug: Chrome silently pauses long utterances after ~15s.
      // Calling resume() periodically keeps it going.
      resumeInterval = setInterval(() => {
        if (window.speechSynthesis.speaking) {
          window.speechSynthesis.resume();
        }
      }, 5000);

      // Watchdog: poll every 200ms to detect when speech truly ends
      watchdog = setInterval(() => {
        if (!window.speechSynthesis.speaking) {
          cleanup();
        }
      }, 200);

      // Safety timeout: 20s max — prevents isSpeaking getting permanently stuck (Chrome bug)
      safetyTimeout = setTimeout(() => {
        window.speechSynthesis.cancel();
        cleanup();
      }, 20000);
    };

    utterance.onend = () => cleanup();
    utterance.onerror = () => cleanup();

    window.speechSynthesis.speak(utterance);
  }, []);

  const handleAudioResponse = useCallback((data) => {
    if (data.error) {
      console.log("Backend:", data.error);
      setIsProcessing(false);
      setIsAutomating(false);
      return;
    }
    
    // Add user + JARVIS messages to the chat history
    setMessages(prev => [
        ...prev, 
        { role: "user", content: data.userText },
        { role: "assistant", content: data.jarvisText }
    ]);
    
    setIsProcessing(false);
    setIsAutomating(false);
    setInterimTranscript("");

    if (data.jarvisText) {
      speakText(data.jarvisText);
    }
  }, [speakText]);

  // Handle window resize for initial positioning if needed
  useEffect(() => {
    const handleResize = () => {
      setBlobPos(prev => ({
        top: Math.min(prev.top, window.innerHeight - blobSize - 30),
        left: Math.min(prev.left, window.innerWidth - blobSize - 30)
      }));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [blobSize]);

  return (
    <div className="app-container">
      <Navbar 
        blobColor={blobColor} setBlobColor={setBlobColor}
        blobSize={blobSize} setBlobSize={setBlobSize}
        isDragMode={isDragMode} setIsDragMode={setIsDragMode}
      />
      {isAutomating && (
        <div className="automating-banner">
          ⚡ Automating — please wait...
        </div>
      )}
      <PlasmaBlob 
        ref={blobRef}
        blobColor={blobColor}
        blobSize={blobSize}
        blobPos={blobPos} setBlobPos={setBlobPos}
        isDragMode={isDragMode} setIsDragMode={setIsDragMode}
        onAudioResponse={handleAudioResponse}
        setInterimTranscript={setInterimTranscript}
        setIsProcessing={setIsProcessing}
        setIsListening={setIsListening}
        setIsAutomating={setIsAutomating}
        isSpeaking={isSpeaking}
      />
      
      <Terminal 
        messages={messages} 
        interimTranscript={interimTranscript}
        isListening={isListening} 
        isProcessing={isProcessing}
      />

      <div className="mic-controls">
        <button 
          className={`mic-btn start-btn ${isListening ? 'active' : ''}`}
          onClick={() => blobRef.current?.startManualRecording()}
          disabled={isProcessing || isSpeaking}
        >
          {isListening ? 'Listening...' : 'Hold or Click to Speak'}
        </button>
        
        {isListening && (
          <>
            <button 
              className="mic-btn send-btn"
              onClick={() => blobRef.current?.stopManualRecording()}
            >
              Send
            </button>
            <button 
              className="mic-btn clear-btn"
              onClick={() => blobRef.current?.cancelRecording()}
            >
              Clear
            </button>
          </>
        )}
      </div>
    </div>
  )
}

export default App
