import React, { useState, useEffect, useRef } from 'react';
import { Loader2 } from 'lucide-react';

export function LazyImage({ src, alt, className, fallback, loadingClassName, ...props }) {
  const [isLoaded, setIsLoaded] = useState(false);
  const [isInView, setIsInView] = useState(false);
  const [error, setError] = useState(false);
  const imgRef = useRef(null);

  useEffect(() => {
    if (!imgRef.current) return;

    // Use Intersection Observer for lazy loading
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setIsInView(true);
            observer.unobserve(entry.target);
          }
        });
      },
      {
        rootMargin: '50px', // Start loading 50px before image comes into view
        threshold: 0.01
      }
    );

    observer.observe(imgRef.current);

    return () => {
      if (imgRef.current) {
        observer.unobserve(imgRef.current);
      }
    };
  }, []);

  const handleLoad = () => {
    setIsLoaded(true);
  };

  const handleError = () => {
    setError(true);
    setIsLoaded(true);
  };

  return (
    <div
      ref={imgRef}
      className={`relative ${className || ''}`}
      style={{ minHeight: props.height || '200px' }}
    >
      {!isLoaded && (
        <div
          className={`absolute inset-0 flex items-center justify-center bg-gray-100 ${loadingClassName || ''}`}
        >
          <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
        </div>
      )}
      
      {isInView && !error && (
        <img
          src={src}
          alt={alt}
          className={`${className || ''} ${isLoaded ? 'opacity-100' : 'opacity-0'} transition-opacity duration-300`}
          onLoad={handleLoad}
          onError={handleError}
          loading="lazy"
          {...props}
        />
      )}
      
      {error && fallback && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-100">
          {fallback}
        </div>
      )}
    </div>
  );
}