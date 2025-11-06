import React from 'react'
export default function KPI({label, value, hint}){
  return (<div className="kpi">
    <h3>{label}</h3>
    <div className="v">{value}</div>
    {hint && <div className="muted" style={{marginTop:6}}>{hint}</div>}
  </div>)
}
