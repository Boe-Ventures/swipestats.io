interface DevDeleteButtonProps {
  profileId: string;
  buttonText: string;
  confirmMessage: string;
  buttonClassName?: string;
  onDelete: (profileId: string) => void;
  isPending: boolean;
}

export function DevDeleteButton({
  profileId,
  buttonText,
  confirmMessage,
  buttonClassName = "w-full rounded bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50",
  onDelete,
  isPending,
}: DevDeleteButtonProps) {
  const handleClick = () => {
    if (confirm(confirmMessage)) {
      onDelete(profileId);
    }
  };

  return (
    <button
      onClick={handleClick}
      disabled={isPending}
      className={buttonClassName}
    >
      {isPending ? "Deleting..." : buttonText}
    </button>
  );
}
