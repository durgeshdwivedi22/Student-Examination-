import { ChevronLeft, ChevronRight, Search } from 'lucide-react';

function ListPagination({ search, setSearch, page, setPage, pageCount, total, pageSize }) {
    const firstItem = total === 0 ? 0 : (page - 1) * pageSize + 1;
    const lastItem = Math.min(page * pageSize, total);

    return (
        <div className="academic-list-controls">
            <label>
                <Search size={16} aria-hidden="true" />
                <input
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search records"
                    aria-label="Search records"
                />
            </label>
            <div className="academic-list-pages">
                <span>{firstItem}-{lastItem} of {total}</span>
                <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1} aria-label="Previous page">
                    <ChevronLeft size={17} />
                </button>
                <span>Page {page} of {pageCount}</span>
                <button type="button" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={page >= pageCount} aria-label="Next page">
                    <ChevronRight size={17} />
                </button>
            </div>
        </div>
    );
}

export default ListPagination;
