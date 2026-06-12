import React, { useEffect, useRef } from 'react';
import './Terminal.css';

const Terminal = ({ messages, interimTranscript, isListening, isProcessing }) => {
  const terminalRef = useRef(null);

  // Auto-scroll to bottom when new messages or interim text comes in
  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [messages, interimTranscript, isProcessing]);

  return (
    <div className="terminal-container">
      <div className="terminal-header">
        <span className="terminal-title">N.E.X.U.S. COM-LINK</span>
        <span className={`status-indicator ${isListening ? 'listening' : ''}`}>
          {isListening ? 'LISTENING...' : 'STANDBY'}
        </span>
      </div>
      <div className="terminal-body" ref={terminalRef}>
        {messages.length === 0 && !interimTranscript && !isProcessing ? (
          <p className="terminal-text placeholder">Awaiting voice input...</p>
        ) : (
          <div className="chat-history">
            {messages.map((msg, idx) => (
              <div key={idx} className={`message-row ${msg.role}`}>
                <span className="message-prefix">
                  {msg.role === 'user' ? 'USER:' : 'JARVIS:'}
                </span>
                <span className="message-content">{msg.content}</span>
              </div>
            ))}
            
            {/* Real-time speaking indicator */}
            {interimTranscript && (
              <div className="message-row user interim">
                <span className="message-prefix">USER:</span>
                <span className="message-content">{interimTranscript}</span>
              </div>
            )}

            {/* AI processing indicator */}
            {isProcessing && (
              <div className="message-row assistant processing">
                <span className="message-prefix">JARVIS:</span>
                <span className="message-content typing-indicator">PROCESSING DATA...</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default Terminal;
