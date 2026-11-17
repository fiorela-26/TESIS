// Tabla CRUD genérica reutilizable
"use client";

import { ReactNode } from "react";

export type Column<T> = {
  header: string;
  accessor: keyof T | ((row: T) => ReactNode);
  width?: string;
};

type Props<T> = {
  data: T[];
  columns: Column<T>[];
  onEdit?: (row: T) => void;
  onDelete?: (row: T) => void;
};

export default function CrudTable<T>({ data, columns, onEdit, onDelete }: Props<T>) {
  return (
    <table className="w-full border-collapse">
      <thead className="bg-gray-100">
        <tr>
          {columns.map((c, i) => (
            <th key={i} className="p-2 text-left" style={{ width: c.width }}>
              {c.header}
            </th>
          ))}
          {(onEdit || onDelete) && <th className="p-2 text-left">Acciones</th>}
        </tr>
      </thead>
      <tbody>
        {data.map((row, idx) => (
          <tr key={idx} className={idx % 2 ? "bg-white" : "bg-gray-50"}>
            {columns.map((c, i) => {
              const value =
                typeof c.accessor === "function"
                  ? c.accessor(row)
                  : (row as any)[c.accessor];
              return (
                <td key={i} className="p-2 border-t">
                  {value}
                </td>
              );
            })}
            {(onEdit || onDelete) && (
              <td className="p-2 border-t space-x-2">
                {onEdit && (
                  <button
                    className="text-indigo-600 hover:underline"
                    onClick={() => onEdit(row)}
                  >
                    Editar
                  </button>
                )}
                {onDelete && (
                  <button
                    className="text-red-600 hover:underline"
                    onClick={() => onDelete(row)}
                  >
                    Eliminar
                  </button>
                )}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
