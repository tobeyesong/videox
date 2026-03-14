/* eslint-disable @next/next/no-img-element */

type UserAvatarProps = {
  className?: string;
  displayName?: string | null;
  email?: string | null;
  photoUrl?: string | null;
};

function getAvatarLabel(displayName?: string | null, email?: string | null) {
  return displayName?.trim() || email?.trim() || "Signed in user";
}

function getAvatarInitials(label: string) {
  const words = label
    .split(/[\s@._-]+/)
    .map((word) => word.trim())
    .filter(Boolean);

  if (words.length === 0) {
    return "V";
  }

  return words
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

export default function UserAvatar({
  className = "",
  displayName,
  email,
  photoUrl,
}: UserAvatarProps) {
  const label = getAvatarLabel(displayName, email);

  return (
    <span
      aria-label={label}
      title={label}
      className={[
        "inline-flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line-strong/70 bg-surface-strong text-sm font-semibold text-foreground shadow-card sm:h-10 sm:w-10",
        className,
      ].join(" ")}
    >
      {photoUrl ? (
        <img src={photoUrl} alt={label} className="h-full w-full object-cover" />
      ) : (
        <span>{getAvatarInitials(label)}</span>
      )}
    </span>
  );
}
