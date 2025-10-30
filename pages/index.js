import { useState, useEffect, useRef } from 'react';
import Head from 'next/head';
import { useSession, signIn, signOut } from 'next-auth/react';
import axios from 'axios';
import ImageModal from '../components/ImageModal';
import styles from '../styles/Home.module.css';

// --- Sub-component 1: Login Screen ---
const LoginScreen = () => (
  <div className={styles.container} style={{ textAlign: 'center', paddingTop: '5rem' }}>
    <Head>
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    </Head>
    <h1 className={styles.header}>My Photo Gallery</h1>
    <p>Please sign in to view and upload your photos.</p>
    <button onClick={() => signIn('google')} className={`${styles.btn} ${styles.btnPrimary}`}>
      Sign in with Google
    </button>
  </div>
);

// --- Sub-component 2: File Upload Section ---
const FileUpload = ({ session, onUploadSuccess }) => {
  const [selectedFiles, setSelectedFiles] = useState([]); // Holds { id, file, previewUrl }
  const [uploadProgress, setUploadProgress] = useState({}); // Holds { [id]: { progress, status, errorMsg } }
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef(null);

  const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL;

  // Effect to clean up Object URLs on unmount
  useEffect(() => {
    return () => {
      selectedFiles.forEach(fileObj => URL.revokeObjectURL(fileObj.previewUrl));
    };
  }, [selectedFiles]); // Run when selectedFiles changes

  const processFiles = (fileList) => {
    if (fileList && fileList.length > 0) {
      setUploadProgress({});
      selectedFiles.forEach(fileObj => URL.revokeObjectURL(fileObj.previewUrl));

      const fileArray = Array.from(fileList);
      const fileObjects = fileArray.map(file => ({
        id: crypto.randomUUID(),
        file: file,
        previewUrl: URL.createObjectURL(file) 
      }));
      setSelectedFiles(fileObjects); 
    }
  };

  const handleFileChange = (e) => {
    processFiles(e.target.files);
  };

  const handleRemoveFile = (idToRemove) => {
    if (uploading) return;
    const fileToRemove = selectedFiles.find(f => f.id === idToRemove);
    if (fileToRemove) {
      URL.revokeObjectURL(fileToRemove.previewUrl); 
    }
    setSelectedFiles(prevFiles => prevFiles.filter(f => f.id !== idToRemove));
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (uploading) return;
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (uploading) return;
    setIsDragging(false);
    
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      processFiles(files);
      if(inputRef.current) {
        inputRef.current.value = null;
      }
    }
  };

  const openFileDialog = () => {
    if (uploading) return;
    inputRef.current.click();
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (selectedFiles.length === 0) {
      setError('Please select one or more files to upload.');
      return;
    }
    if (!session?.djangoToken) {
      setError('You must be logged in to upload.');
      return;
    }

    setUploading(true);
    setError(null);

    const initialProgress = {};
    selectedFiles.forEach(f => {
      initialProgress[f.id] = { progress: 0, status: 'uploading', errorMsg: null };
    });
    setUploadProgress(initialProgress);

    const uploadPromises = selectedFiles.map(fileObj => {
      const formData = new FormData();
      formData.append('image', fileObj.file);

      return axios.post(
        `${apiBaseUrl}/api/photos/`,
        formData,
        {
          headers: {
            'Content-Type': 'multipart/form-data',
            Authorization: `Token ${session.djangoToken}`,
          },
          onUploadProgress: (progressEvent) => {
            if (progressEvent.total) {
              const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
              setUploadProgress(prev => ({
                ...prev,
                [fileObj.id]: { ...prev[fileObj.id], progress: percent }
              }));
            }
          }
        }
      ).then(response => {
        setUploadProgress(prev => ({
          ...prev,
          [fileObj.id]: { ...prev[fileObj.id], progress: 100, status: 'complete' }
        }));
        return { status: 'fulfilled', value: response.data, id: fileObj.id };
      }).catch(error => {
        const errorMsg = error.response?.data?.error || "Upload failed";
        setUploadProgress(prev => ({
          ...prev,
          [fileObj.id]: { ...prev[fileObj.id], progress: 0, status: 'error', errorMsg }
        }));
        return { status: 'rejected', reason: errorMsg, id: fileObj.id };
      });
    });

    const results = await Promise.all(uploadPromises);

    const newPhotos = [];
    const failedUploads = [];
    results.forEach(result => {
      if (result.status === 'fulfilled') {
        newPhotos.push(result.value);
      } else {
        failedUploads.push(result.id);
      }
    });

    if (newPhotos.length > 0) {
      onUploadSuccess(newPhotos); // Pass new photos to parent
    }
    
    if (failedUploads.length > 0) {
      setError(`Successfully uploaded ${newPhotos.length} photos. ${failedUploads.length} failed.`);
    }

    setTimeout(() => {
      selectedFiles.forEach(f => URL.revokeObjectURL(f.previewUrl));
      setSelectedFiles([]);
      setUploadProgress({});
      setUploading(false);
      if (inputRef.current) inputRef.current.value = null;
    }, 3000);
  };

  return (
    <section className={styles.uploadSection}>
      <h2>Upload New Photos</h2>
      <form onSubmit={handleUpload}>
        <div 
          className={`dropzone ${isDragging ? 'dragging' : ''}`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={openFileDialog}
          role="button"
          tabIndex="0"
          onKeyPress={(e) => { if((e.key === 'Enter' || e.key === ' ') && !uploading) openFileDialog(); }}
        >
          <input 
            ref={inputRef}
            type="file" 
            accept="image/*" 
            onChange={handleFileChange} 
            multiple
            disabled={uploading}
            style={{ display: 'none' }}
            onClick={(e) => { e.target.value = null }}
          />
          <p>Drag & drop your photos here, or click to select files</p>
        </div>
        <button 
          type="submit" 
          disabled={uploading || selectedFiles.length === 0} 
          className={`${styles.btn} ${styles.btnPrimary}`}
          style={{ marginTop: '1.5rem', width: '100%' }}
        >
          {uploading ? 'Uploading...' : `Upload ${selectedFiles.length} Photo(s)`}
        </button>
      </form>

      {selectedFiles.length > 0 && (
        <div className="file-preview-container">
          <h4>Selected Files:</h4>
          <ul className="file-preview-list">
            {selectedFiles.map((fileObj) => {
              const progressState = uploadProgress[fileObj.id];
              return (
                <li key={fileObj.id} className="file-preview-item">
                  <img src={fileObj.previewUrl} alt={fileObj.file.name} className="preview-thumbnail" />
                  <button 
                    type="button" 
                    onClick={() => handleRemoveFile(fileObj.id)}
                    className="remove-file-btn"
                    aria-label={`Remove ${fileObj.file.name}`}
                    disabled={uploading}
                  >
                    &times;
                  </button>
                  {progressState && (
                    <div className="progress-overlay">
                      {progressState.status === 'uploading' && (
                        <>
                          <div className="progress-bar" style={{ width: `${progressState.progress}%` }} />
                          <span className="progress-text">{progressState.progress}%</span>
                        </>
                      )}
                      {progressState.status === 'complete' && <span className="status-text complete">✔</span>}
                      {progressState.status === 'error' && (
                        <>
                          <span className="status-text error">✖</span>
                          <span className="error-tooltip">{progressState.errorMsg}</span>
                        </>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {error && <p style={{ color: '#d93025', marginTop: '1rem' }}>{error}</p>}
    </section>
  );
};

// --- Sub-component 3: Photo Gallery Grid ---
const PhotoGrid = ({ photos, isLoading, onImageClick, error }) => (
  <section>
    <h2>Your Photos</h2>
    {isLoading ? (
      <p className={styles.loading}>Loading photos...</p>
    ) : error ? (
       <p style={{ color: '#d93025' }}>{error}</p>
    ) : photos.length > 0 ? (
      <div className={styles.gallery}>
        {photos.map((photo) => (
          <div 
            key={photo.id} 
            className={styles.photoCard}
            onClick={() => onImageClick(photo.image_url)}
          >
            <img
              src={photo.thumbnail_url}
              alt={`Uploaded by ${photo.user_name || 'user'}`}
            />
          </div>
        ))}
      </div>
    ) : (
      <p className={styles.emptyState}>You haven't uploaded any photos yet. Get started!</p>
    )}
  </section>
);


// --- Main Home Component ---
export default function Home() {
  const { data: session, status } = useSession();
  const [photos, setPhotos] = useState([]);
  const [selectedImage, setSelectedImage] = useState(null);
  const [isLoadingPhotos, setIsLoadingPhotos] = useState(true);
  const [fetchError, setFetchError] = useState(null);

  const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL;

  // Fetch photos
  useEffect(() => {
    const fetchPhotos = async () => {
      if (!session?.djangoToken) return;
      setIsLoadingPhotos(true);
      setFetchError(null);
      try {
        const response = await axios.get(`${apiBaseUrl}/api/photos/`, {
          headers: { Authorization: `Token ${session.djangoToken}` },
        });
        setPhotos(response.data);
      } catch (err) {
        console.error('Error fetching photos:', err);
        setFetchError('Could not load photos. Please try refreshing.');
      } finally {
        setIsLoadingPhotos(false);
      }
    };

    if (status === 'authenticated') {
      fetchPhotos();
    }
    if (status === 'unauthenticated') {
      setIsLoadingPhotos(false);
    }
  }, [status, session]);

  // Callback for when uploads are successful
  const handleUploadSuccess = (newPhotos) => {
    setPhotos(prevPhotos => [...newPhotos, ...prevPhotos]);
  };

  // Render logic
  if (status !== 'authenticated' && status !== 'loading') {
    return <LoginScreen />;
  }

  return (
    <>
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      </Head>

      <ImageModal imageUrl={selectedImage} onClose={() => setSelectedImage(null)} />

      <main className={styles.container}>
        <header className={styles.header}>
          <div>
            <h1>Photo Gallery</h1>
            <p className={styles.welcomeMessage}>Welcome, {session?.user?.name || session?.user?.email}!</p>
          </div>
          <button onClick={() => signOut()} className={`${styles.btn} ${styles.btnSecondary}`}>
            Sign out
          </button>
        </header>

        <FileUpload session={session} onUploadSuccess={handleUploadSuccess} />
        
        <PhotoGrid 
          photos={photos} 
          isLoading={isLoadingPhotos}
          error={fetchError}
          onImageClick={(url) => setSelectedImage(url)}
        />
      </main>

      {/* --- STYLES (Unchanged) --- */}
      <style jsx>{`
        /* --- NEW STYLES for dropzone --- */
        .dropzone {
          border: 2px dashed #ccc;
          border-radius: 8px;
          padding: 2.5rem;
          text-align: center;
          color: #777;
          cursor: pointer;
          transition: border-color 0.3s ease, background-color 0.3s ease;
        }
        .dropzone p {
          margin: 0;
          font-size: 1.1rem;
        }
        .dropzone:hover {
          border-color: #0070f3;
          background-color: #f9f9f9;
        }
        .dropzone.dragging {
          border-color: #0070f3;
          border-style: solid;
          background-color: #e6f7ff;
        }

        .file-preview-container {
          margin-top: 1.5rem;
          border-top: 1px solid #eee;
          padding-top: 1.5rem;
        }
        .file-preview-container h4 {
          margin: 0 0 1rem 0;
          font-weight: 500;
          color: #333;
        }
        .file-preview-list {
          list-style: none;
          padding: 0;
          margin: 0;
          display: flex; /* Changed to flex */
          flex-wrap: wrap; /* Allow wrapping */
          gap: 1rem; /* Add gap between items */
        }
        .file-preview-item {
          position: relative; 
          width: 100px;
          height: 100px;
          border-radius: 8px;
          overflow: hidden; 
          border: 1px solid #ddd;
          box-shadow: 0 2px 4px rgba(0,0,0,0.05);
        }
        .preview-thumbnail {
          width: 100%;
          height: 100%;
          object-fit: cover; 
        }
        .remove-file-btn {
          position: absolute; 
          top: 4px;
          right: 4px;
          background: rgba(0, 0, 0, 0.6);
          border: none;
          color: white;
          width: 24px;
          height: 24px;
          border-radius: 50%;
          cursor: pointer;
          font-size: 1.2rem;
          line-height: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: background-color 0.2s ease;
          z-index: 10;
        }
        .remove-file-btn:hover {
          background-color: #d93025;
        }
        .remove-file-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        /* --- Progress Overlay Styles --- */
        .progress-overlay {
          position: absolute;
          top: 0;
          left: 0;
          width: 100%;
          height: 100%;
          background: rgba(0, 0, 0, 0.4);
          display: flex;
          align-items: center;
          justify-content: center;
          color: white;
          font-weight: bold;
          z-index: 5;
        }
        .progress-bar {
          position: absolute;
          bottom: 0;
          left: 0;
          height: 6px;
          background: #0070f3;
          transition: width 0.1s linear;
        }
        .progress-text {
          font-size: 1.1rem;
          text-shadow: 1px 1px 2px rgba(0,0,0,0.5);
        }
        .status-text {
          font-size: 2.5rem;
        }
        .status-text.complete {
          color: #28a745;
          background: rgba(255, 255, 255, 0.8);
          border-radius: 50%;
          width: 50px;
          height: 50px;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .status-text.error {
          color: #d93025;
          background: rgba(255, 255, 255, 0.8);
          border-radius: 50%;
          width: 50px;
          height: 50px;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .error-tooltip {
          display: none;
          position: absolute;
          bottom: -30px;
          background: #333;
          color: white;
          padding: 5px 10px;
          border-radius: 4px;
          font-size: 0.8rem;
          font-weight: normal;
        }
        .status-text.error:hover + .error-tooltip,
        .error-tooltip:hover {
          display: block;
        }

        /* --- ADDED MEDIA QUERIES --- */
        @media (max-width: 600px) {
          .dropzone {
            padding: 1.5rem;
          }
          .dropzone p {
            font-size: 1rem;
          }
          .file-preview-item {
            width: 80px;
            height: 80px;
          }
          .file-preview-list {
            gap: 0.75rem;
          }
        }
      `}</style>

      {/* --- GLOBAL STYLES (Unchanged) --- */}
      <style jsx global>{`
        @media (max-width: 600px) {
          /* Target the hashed class for .container */
          main[class*="Home_container"] {
            padding: 1rem !important;
          }
          
          /* Target the hashed class for .header */
          header[class*="Home_header"] {
            flex-direction: column !important;
            align-items: flex-start !important;
            gap: 1rem;
          }

          header[class*="Home_header"] h1 {
            font-size: 2rem !important;
          }

          /* --- REMOVED flex rules for uploadForm --- */

          /* Target the hashed class for .gallery */
          div[class*="Home_gallery"] {
            grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)) !important;
            gap: 0.75rem !important;
          }

          /* Target the hashed class for .photoCard */
          div[class*="Home_photoCard"] img {
             height: 120px !important;
          }

          /* Hide hover effect on mobile */
          div[class*="Home_photoCard"]::after {
            display: none !important;
          }
        }
      `}</style>
    </>
  );
}

