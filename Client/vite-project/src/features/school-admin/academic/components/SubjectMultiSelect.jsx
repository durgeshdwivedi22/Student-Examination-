import { Check, ChevronDown } from 'lucide-react';

function SubjectMultiSelect({ options, selectedIds, inheritedSubjects, disabled, onChange }) {
    const inheritedIds = new Set(inheritedSubjects.map((subject) => String(subject.SubjectMasterId)));
    const displayedCount = selectedIds.length + inheritedIds.size;
    const toggle = (id) => {
        onChange(selectedIds.includes(id)
            ? selectedIds.filter((selectedId) => selectedId !== id)
            : [...selectedIds, id]);
    };

    return (
        <div className="academic-subject-field">
            <span className="academic-field-label">Subjects</span>
            <details className="academic-subject-select" aria-disabled={disabled}>
                <summary aria-disabled={disabled}>
                    <span>{displayedCount ? `${displayedCount} assigned${inheritedIds.size ? ` (${inheritedIds.size} inherited)` : ''}` : 'Choose subjects'}</span>
                    <ChevronDown size={17} />
                </summary>
                <div className="academic-subject-options">
                    {options.length === 0 ? <p>No subjects available. Add subjects in Subject Master first.</p> : options.map((subject) => {
                        const id = String(subject.SubjectMasterId);
                        const inherited = inheritedIds.has(id);
                        const checked = selectedIds.includes(id) || inherited;
                        return (
                            <label key={id} className={checked ? 'checked' : ''}>
                                <input type="checkbox" checked={checked} onChange={() => toggle(id)} disabled={disabled || inherited || !subject.IsActive} />
                                <span>{subject.SubjectName}{inherited ? ' (inherited)' : ''}</span>
                                {checked && <Check size={15} />}
                            </label>
                        );
                    })}
                    {inheritedSubjects.length > 0 && (
                        <p className="academic-inherited-hint">
                            {inheritedSubjects.length} subject{inheritedSubjects.length === 1 ? '' : 's'} also apply from a broader class or stream mapping.
                        </p>
                    )}
                </div>
            </details>
            {selectedIds.length > 0 && (
                <div className="academic-subject-chips">
                    {options.filter((subject) => selectedIds.includes(String(subject.SubjectMasterId))).map((subject) => (
                        <span key={subject.SubjectMasterId}>{subject.SubjectName}</span>
                    ))}
                    {inheritedSubjects.map((subject) => (
                        <span className="inherited" key={`inherited-${subject.SubjectMasterId}`}>{subject.SubjectName} · inherited</span>
                    ))}
                </div>
            )}
            {options.length === 0 && <small>No subjects available. Add subjects on the Subjects page first.</small>}
        </div>
    );
}

export default SubjectMultiSelect;
