"use client";

import { useId } from "react";
import { InquiryType, type Inquiry } from "../types/assessment";

export type InquiryResponseFieldProps = {
  inquiry: Inquiry;
  value: string;
  onChange?: (value: string) => void;
  editable?: boolean;
};

// The public contract uses semicolons. Commas are also accepted for legacy forms.
const parseChoices = (value: string) => value.split(/[;,]/).map((item) => item.trim()).filter(Boolean);

function parseRubricSelections(value: string, rowCount: number, optionCount: number): number[] {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return Array(rowCount).fill(-1);
    return Array.from({ length: rowCount }, (_, index) => {
      const selected = parsed[index];
      return typeof selected === "number" && Number.isInteger(selected) && selected >= 0 && selected < optionCount
        ? selected
        : -1;
    });
  } catch {
    return Array(rowCount).fill(-1);
  }
}

export default function InquiryResponseField({ inquiry, value, onChange, editable = false }: InquiryResponseFieldProps) {
  const id = useId();
  const canEdit = editable && typeof onChange === "function";

  if (inquiry.type === InquiryType.FREE_RESPONSE) {
    return (
      <div className="space-y-2">
        <label htmlFor={`${id}-${inquiry.id}`} className="block text-sm font-semibold text-slate-800">{inquiry.question}</label>
        <textarea
          id={`${id}-${inquiry.id}`}
          className="w-full min-h-28 rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
          value={value}
          onChange={(event) => onChange?.(event.target.value)}
          rows={4}
          disabled={!canEdit}
          aria-label={inquiry.question}
        />
      </div>
    );
  }

  if (inquiry.type === InquiryType.RATING) {
    const labels = parseChoices(inquiry.labels);
    return (
      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-slate-800">{inquiry.question}</legend>
        <div className="flex flex-wrap items-center gap-3">
          {labels[0] && <span className="text-xs text-slate-500">{labels[0]}</span>}
          {Array.from({ length: inquiry.scale }, (_, index) => {
            const rating = index + 1;
            return (
              <label key={rating} className="flex min-w-8 cursor-pointer flex-col items-center gap-1 text-sm text-slate-700">
                <input
                  type="radio"
                  name={`${id}-${inquiry.id}`}
                  value={rating}
                  checked={value === String(rating)}
                  onChange={() => onChange?.(String(rating))}
                  disabled={!canEdit}
                  className="h-4 w-4 accent-blue-600"
                />
                <span>{rating}</span>
              </label>
            );
          })}
          {labels[1] && <span className="text-xs text-slate-500">{labels[1]}</span>}
        </div>
      </fieldset>
    );
  }

  if (inquiry.type === InquiryType.RUBRIC) {
    const options = parseChoices(inquiry.options);
    const selectedValues = parseRubricSelections(value, inquiry.rows.length, options.length);
    const handleRubricChange = (rowIndex: number, columnIndex: number) => {
      const updated = [...selectedValues];
      updated[rowIndex] = columnIndex;
      onChange?.(JSON.stringify(updated));
    };

    return (
      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-slate-800">{inquiry.question}</legend>
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[520px] border-collapse text-sm">
            <thead className="bg-slate-50">
              <tr>
                <th scope="col" className="w-40 border-b border-slate-200 px-3 py-2 text-left font-semibold text-slate-700">Criterion</th>
                {options.map((option) => (
                  <th key={option} scope="col" className="border-b border-slate-200 px-2 py-2 text-center font-semibold text-slate-700">{option}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {inquiry.rows.map((row, rowIndex) => (
                <tr key={`${inquiry.id}-${rowIndex}`}>
                  <th scope="row" className="border-b border-slate-200 px-3 py-3 text-left font-medium text-slate-700">{row.label}</th>
                  {options.map((option, columnIndex) => (
                    <td key={option} className="border-b border-slate-200 px-2 py-3 text-center">
                      <input
                        type="radio"
                        name={`${id}-${inquiry.id}-row-${rowIndex}`}
                        aria-label={`${row.label}: ${option}`}
                        checked={selectedValues[rowIndex] === columnIndex}
                        onChange={() => handleRubricChange(rowIndex, columnIndex)}
                        disabled={!canEdit}
                        className="h-4 w-4 accent-blue-600"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </fieldset>
    );
  }

  return null;
}
