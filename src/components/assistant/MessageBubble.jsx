import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { ChevronDown, CheckCircle2, Loader2, XCircle, Wrench } from 'lucide-react';

const FunctionDisplay = ({ toolCall }) => {
  const [expanded, setExpanded] = useState(false);
  const status = toolCall.status;
  const isFailed = status === 'failed' || status === 'error';
  const isRunning = ['pending', 'running', 'in_progress'].includes(status);
  const proj = toolCall.display_projection || {};
  const hideDetails = proj.hide_details && proj.details_redacted;
  const label = proj.label || toolCall.name;

  let parsedResults = toolCall.results;
  try { if (typeof parsedResults === 'string') parsedResults = JSON.parse(parsedResults); } catch { /* keep raw */ }
  const resultFailed = parsedResults && typeof parsedResults === 'object' && parsedResults.success === false;
  const failed = isFailed || resultFailed;

  return (
    <div className="mt-2 text-xs border border-blue-100 rounded-lg bg-blue-50/50 overflow-hidden">
      <button
        onClick={() => !hideDetails && setExpanded(!expanded)}
        className="w-full flex items-center gap-2 px-3 py-2 hover:bg-blue-50"
        disabled={hideDetails}
      >
        {failed ? <XCircle className="w-3.5 h-3.5 text-red-500" /> : isRunning ? <Loader2 className="w-3.5 h-3.5 text-blue-500 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5 text-green-500" />}
        <Wrench className="w-3 h-3 text-gray-400" />
        <span className="font-medium text-gray-700">{isRunning ? (proj.active_label || label) : failed ? (proj.error_label || label) : label}</span>
        {!hideDetails && <ChevronDown className={`w-3.5 h-3.5 ml-auto transition-transform ${expanded ? 'rotate-180' : ''}`} />}
      </button>
      {expanded && !hideDetails && (
        <div className="px-3 py-2 border-t border-blue-100 space-y-1">
          {toolCall.arguments_string && (
            <div>
              <span className="font-semibold text-gray-500">Parameters:</span>
              <pre className="mt-1 whitespace-pre-wrap break-words text-gray-600">{toolCall.arguments_string}</pre>
            </div>
          )}
          {parsedResults != null && (
            <div>
              <span className="font-semibold text-gray-500">Result:</span>
              <pre className="mt-1 whitespace-pre-wrap break-words text-gray-600">{typeof parsedResults === 'string' ? parsedResults : JSON.stringify(parsedResults, null, 2)}</pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default function MessageBubble({ message }) {
  const isUser = message.role === 'user';
  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[85%] rounded-2xl px-4 py-3 ${isUser ? 'bg-blue-600 text-white' : 'bg-white border border-gray-200 text-gray-800 shadow-sm'}`}>
        {message.content && (isUser
          ? <p className="text-sm whitespace-pre-wrap">{message.content}</p>
          : <ReactMarkdown className="text-sm prose prose-sm max-w-none prose-p:my-1 prose-li:my-0 prose-headings:mb-1 prose-code:text-blue-600">{message.content}</ReactMarkdown>)}
        {message.tool_calls?.map((tc, i) => <FunctionDisplay key={i} toolCall={tc} />)}
      </div>
    </div>
  );
}