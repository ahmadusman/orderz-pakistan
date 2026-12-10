import React from 'react';

// `video` block — an uploaded/hosted video file or a YouTube/Vimeo embed.
function embedUrl(url = '') {
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([\w-]{6,})/);
  if (yt) return `https://www.youtube.com/embed/${yt[1]}`;
  const vimeo = url.match(/vimeo\.com\/(\d+)/);
  if (vimeo) return `https://player.vimeo.com/video/${vimeo[1]}`;
  return null;
}

export default function VideoBlock({ data = {} }) {
  const { video_url, poster_url, caption } = data;
  if (!video_url) return null;

  const embed = embedUrl(video_url);

  return (
    <section className="py-16 bg-white">
      <div className="max-w-4xl mx-auto px-6">
        <div className="rounded-3xl overflow-hidden shadow-xl ring-1 ring-black/5 bg-black">
          {embed ? (
            <div className="relative w-full aspect-video">
              <iframe
                src={embed}
                title={caption || 'Video'}
                className="absolute inset-0 w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          ) : (
            <video src={video_url} poster={poster_url} controls playsInline className="w-full aspect-video" />
          )}
        </div>
        {caption && <p className="text-center text-sm text-gray-500 mt-4">{caption}</p>}
      </div>
    </section>
  );
}