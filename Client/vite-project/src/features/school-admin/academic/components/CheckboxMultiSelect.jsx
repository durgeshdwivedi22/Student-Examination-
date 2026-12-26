import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Check } from 'lucide-react';

function CheckboxMultiSelect({
    label,
    options,
    value,
    onChange,
    disabled = false,
    emptyMessage
}) {
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef(null);

    const selected = options.filter((option) =>
        value.includes(String(option.value))
    );

    useEffect(() => {
        const handleOutsideClick = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        };

        document.addEventListener('mousedown', handleOutsideClick);

        return () => {
            document.removeEventListener('mousedown', handleOutsideClick);
        };
    }, []);

    const toggleValue = (optionValue) => {
        const id = String(optionValue);

        onChange(
            value.includes(id)
                ? value.filter((item) => item !== id)
                : [...new Set([...value, id])]
        );
        setIsOpen(false);
    };

    return (
        <div className="academic-multi-select" ref={dropdownRef}>
            <span className="academic-multi-select-label">{label}</span>

            <div className="academic-multi-select-menu">
                <button
                    type="button"
                    className="academic-multi-select-trigger"
                    aria-expanded={isOpen}
                    onClick={() => setIsOpen((current) => !current)}
                    disabled={disabled}
                >
                    <span>
                        {selected.length
                            ? `${selected.length} selected`
                            : `Choose ${label.toLowerCase()}`}
                    </span>

                    <ChevronDown size={17} />
                </button>

                {isOpen && (
                    <div className="academic-multi-select-options">
                        {options.length ? (
                            options.map((option) => {
                                const checked = value.includes(String(option.value));

                                return (
                                    <button
                                        type="button"
                                        key={option.value}
                                        className={`academic-multi-select-option ${checked ? 'selected' : ''}`}
                                        aria-pressed={checked}
                                        onClick={() => toggleValue(option.value)}
                                    >
                                        <span className="academic-multi-select-checkbox" aria-hidden="true">
                                            {checked && <Check size={13} />}
                                        </span>

                                        {option.label}
                                    </button>
                                );
                            })
                        ) : (
                            <span className="academic-multi-select-empty">
                                {emptyMessage}
                            </span>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}

export default CheckboxMultiSelect;