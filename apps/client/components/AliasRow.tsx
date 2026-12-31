import React from 'react';
import { AliasAddress, AliasButtons, AliasItemProps, AliasStatus, AliasTime } from './AliasParts';
import NoteEditor from './NoteEditor';

/** One address in the table of the dashboard. */
const AliasRow: React.FC<AliasItemProps> = (props) => (
  <tr className="bg-white hover:bg-slate-50/50 transition-colors">
    <td className="px-3 lg:px-6 py-4 font-medium text-slate-900">
      <NoteEditor note={props.alias.note} onSave={props.onSaveNote} />
      <AliasAddress {...props} />
    </td>
    <td className="px-3 lg:px-6 py-4 whitespace-nowrap">
      <AliasTime {...props} />
    </td>
    <td className="px-3 lg:px-6 py-4">
      <AliasStatus alias={props.alias} />
    </td>
    <td className="px-3 lg:px-6 py-4 text-right space-x-1 whitespace-nowrap">
      <AliasButtons {...props} />
    </td>
  </tr>
);

export default AliasRow;
