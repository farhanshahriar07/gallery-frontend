import React from 'react';
import styles from '../styles/ImageModal.module.css'; // Import the CSS Module

// This function triggers the browser's download functionality
const handleDownload = (imageUrl) => {
  // Use a temporary anchor tag to trigger the download
  fetch(imageUrl)
    .then(response => response.blob())
    .then(blob => {
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.style.display = 'none';
      a.href = url;
      // Provide a generic name for the downloaded file
      a.download = `photo-${new Date().getTime()}.jpg`; 
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      a.remove();
    })
    .catch(() => alert('Could not download image!'));
};

const ImageModal = ({ imageUrl, onClose }) => {
  if (!imageUrl) return null;

  return (
    // The backdrop, clicking it calls onClose
    <div className={styles.backdrop} onClick={onClose}>
      {/* The modal, clicking it stops propagation so it doesn't close */}
      <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
        <button className={styles.closeButton} onClick={onClose}>&times;</button>
        <img src={imageUrl} alt="Full size view" className={styles.fullImage} />
        <button 
          className={styles.downloadButton} 
          onClick={() => handleDownload(imageUrl)}>
          Download
        </button>
      </div>
    </div>
  );
};

export default ImageModal;