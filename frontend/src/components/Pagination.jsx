import React, { useState, useRef, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';

export default function Pagination({
  currentPage,
  totalPages,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50]
}) {
  const [showSizeDropdown, setShowSizeDropdown] = useState(false);
  const dropdownRef = useRef(null);

  // Đóng menu thả xuống khi nhấp chuột ra ngoài.
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setShowSizeDropdown(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Tính các số trang sẽ hiển thị với dấu ba chấm giống như hình ảnh: 1 2 3 4 5 ... totalPages
  const renderPageNumbers = () => {
    const pages = [];

    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      if (currentPage <= 4) {
        pages.push(1, 2, 3, 4, 5, '...', totalPages);
      } else if (currentPage >= totalPages - 3) {
        pages.push(1, '...', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
      } else {
        pages.push(1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages);
      }
    }

    return pages;
  };

  return (
    <div className="custom-pagination-wrapper">
      {/* Các nút điều hướng trang */}
      <div className="pagination-btn-group">
        {/* Nút Trang trước */}
        <button
          className="pg-arrow-btn"
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          disabled={currentPage === 1}
          aria-label="Trang trước"
        >
          <ChevronLeft size={16} />
        </button>

        {/* Các số trang */}
        {renderPageNumbers().map((page, index) => {
          if (page === '...') {
            return (
              <span key={`dots-${index}`} className="pg-dots">
                •••
              </span>
            );
          }
          const isActive = currentPage === page;
          return (
            <button
              key={`page-${page}`}
              className={`pg-num-item ${isActive ? 'active' : ''}`}
              onClick={() => onPageChange(page)}
            >
              {page}
            </button>
          );
        })}

        {/* Nút Trang sau */}
        <button
          className="pg-arrow-btn"
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          disabled={currentPage === totalPages}
          aria-label="Trang sau"
        >
          <ChevronRight size={16} />
        </button>
      </div>

      {/* Hộp chọn số trang & Menu thả xuống bật lên khớp với hình ảnh của người dùng */}
      <div className="pg-size-selector-container" ref={dropdownRef}>
        <div
          className="pg-size-box"
          onClick={() => setShowSizeDropdown(!showSizeDropdown)}
          title="Chọn số lượng hiển thị mỗi trang"
        >
          <span className="pg-size-cursor">|</span>
          <span className="pg-size-text">{pageSize} / trang</span>
          <Search size={14} className="pg-size-icon" />
        </div>

        {/* Menu thả xuống bật lên */}
        {showSizeDropdown && (
          <div className="pg-size-dropdown-popover">
            {pageSizeOptions.map((opt) => {
              const isSelected = pageSize === opt;
              return (
                <button
                  key={opt}
                  className={`pg-size-option-btn ${isSelected ? 'selected' : ''}`}
                  onClick={() => {
                    onPageSizeChange(opt);
                    setShowSizeDropdown(false);
                  }}
                >
                  {opt} / trang
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
