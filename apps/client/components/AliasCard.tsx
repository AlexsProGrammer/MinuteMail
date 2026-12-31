import React from 'react';
import { AliasAddress, AliasButtons, AliasItemProps, AliasStatus, AliasTime } from './AliasParts';
import NoteEditor from './NoteEditor';

/** One address on a phone. */
const AliasCard: React.FC<AliasItemProps> = (props) => (
  <li className="p-4 space-y-2 text-slate-900 font-medium">
    <NoteEditor note={props.alias.note} onSave={props.onSaveNote} />
    <AliasAddress {...props} />
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-normal">
      <AliasStatus alias={props.alias} />
      <AliasTime {...props} />
      <div className="ml-auto flex items-center">
        <AliasButtons {...props} />
      </div>
    </div>
  </li>
);

export default AliasCard;
