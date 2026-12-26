import { useMemo, useState } from 'react';

const PAGE_SIZE = 5;

export default function usePaginatedSearch(records) {
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const filteredRecords = useMemo(() => {
        const query = search.trim().toLocaleLowerCase();
        if (!query) return records;
        return records.filter((record) => Object.values(record)
            .filter((value) => typeof value === 'string' || typeof value === 'number')
            .some((value) => String(value).toLocaleLowerCase().includes(query)));
    }, [records, search]);
    const pageCount = Math.max(1, Math.ceil(filteredRecords.length / PAGE_SIZE));
    const currentPage = Math.min(page, pageCount);
    const visibleRecords = useMemo(() => filteredRecords.slice(
        (currentPage - 1) * PAGE_SIZE,
        currentPage * PAGE_SIZE
    ), [currentPage, filteredRecords]);

    const changeSearch = (value) => {
        setSearch(value);
        setPage(1);
    };

    return {
        search,
        setSearch: changeSearch,
        page: currentPage,
        setPage,
        pageCount,
        total: filteredRecords.length,
        visibleRecords,
        pageSize: PAGE_SIZE
    };
}
