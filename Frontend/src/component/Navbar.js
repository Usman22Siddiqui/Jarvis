import React, { useState } from 'react';
import './Navbar.css';

const Navbar = ({ blobColor, setBlobColor, blobSize, setBlobSize, isDragMode, setIsDragMode }) => {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isBlobMenuOpen, setIsBlobMenuOpen] = useState(false);

  return (
    <nav className="navbar-container">
      <div className="navbar-logo">
        NEXUS
      </div>
      
      <div className="navbar-links">
        <div className="settings-wrapper">
          <button 
            className={`nav-link settings-btn ${isSettingsOpen ? 'active' : ''}`}
            onClick={() => setIsSettingsOpen(!isSettingsOpen)}
          >
            Settings <span style={{ fontSize: '0.8em', marginLeft: '5px' }}>{isSettingsOpen ? '▲' : '▼'}</span>
          </button>
          
          {isSettingsOpen && (
            <div className="settings-dropdown">
              <div 
                className="dropdown-item"
                onClick={() => setIsBlobMenuOpen(!isBlobMenuOpen)}
              >
                Blob Config <span style={{ fontSize: '0.8em' }}>{isBlobMenuOpen ? '▲' : '▼'}</span>
              </div>
              
              {isBlobMenuOpen && (
                <div className="blob-submenu">
                  <div className="submenu-group">
                    <label>Color</label>
                    <input 
                      type="color" 
                      value={blobColor} 
                      onChange={(e) => setBlobColor(e.target.value)} 
                      className="color-picker"
                    />
                  </div>
                  
                  <div className="submenu-group">
                    <label>Size: {blobSize}px</label>
                    <input 
                      type="range" 
                      min="150" 
                      max="800" 
                      value={blobSize} 
                      onChange={(e) => setBlobSize(Number(e.target.value))} 
                      className="range-slider"
                    />
                  </div>
                  
                  <div className="submenu-group">
                    <button 
                      className={`action-btn ${isDragMode ? 'active-drag' : ''}`}
                      onClick={() => setIsDragMode(!isDragMode)}
                    >
                      {isDragMode ? 'Save Position' : 'Reposition Blob'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </nav>
  );
};

export default Navbar;
