import React from "react";

export default function EditableTable({ rows, setRows, columns, addLabel = "Add Row" }) {
  // Update value in specific cell
  const update = (i, key, val) => {
    const next = rows.slice();
    next[i] = { ...next[i], [key]: val };
    setRows(next);
  };

  // Add new row
  const add = () => {
    const defaults = Object.fromEntries(columns.map(c => [c.key, c.default ?? ""]));
    setRows([...rows, defaults]);
  };

  // Delete row
  const del = (i) => setRows(rows.filter((_, k) => k !== i));

  return (
    <div className="card">

      <div className="table-wrapper">
        <table>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.key}>{c.label}</th>
              ))}
              <th></th>
            </tr>
          </thead>

          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {columns.map((c) => (
                  <td key={c.key}>
                    <input
                      value={r[c.key]}
                      type={c.type || "text"}
                      step={c.step || "any"}
                      onChange={(e) =>
                        update(
                          i,
                          c.key,
                          c.type === "number"
                            ? Number(e.target.value)
                            : e.target.value
                        )
                      }
                    />
                  </td>
                ))}
                <td>
                  <button className="remove-btn" onClick={() => del(i)}>
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="row">
        <button onClick={add}>{addLabel}</button>
      </div>
    </div>
  );
}
