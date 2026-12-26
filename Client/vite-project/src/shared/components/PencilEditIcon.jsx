function PencilEditIcon({ size = 15 }) {
    return (
        <svg
            className="edit-pencil-icon"
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d="M4 20l4.2-1 10.9-10.9a2.1 2.1 0 0 0-3-3L5.2 16 4 20z" />
            <path d="M14.8 6.3l3 3" />
        </svg>
    );
}

export default PencilEditIcon;
