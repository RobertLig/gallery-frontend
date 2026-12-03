import React, { useEffect, useState } from "react";

export default function UserAvatar({ name, src, className = "" }) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [src]);

  const initial = name?.trim().charAt(0).toUpperCase() || "•";
  if (!src || imageFailed) {
    return <span className={`avatar-fallback ${className}`} aria-label={name || "User"}>{initial}</span>;
  }

  return (
    <img
      className={className}
      src={src}
      alt={name ? `${name} profile` : "User profile"}
      referrerPolicy="no-referrer"
      onError={() => setImageFailed(true)}
    />
  );
}
