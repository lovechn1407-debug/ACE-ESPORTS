import React, { useEffect, useRef, useState } from 'react';
import { Button, Chip, Input, Label, TextField } from '@heroui/react';
import {
  Bold,
  Clock,
  Eye,
  EyeOff,
  Italic,
  List,
  Palette,
  RemoveFormatting,
  Underline,
} from 'lucide-react';
import {
  MAINTENANCE_TEMPLATES,
  type MaintenanceTemplateKey,
  formatDateTimeLocalValue,
  parseMaintenanceEndTime,
} from '../../utils/maintenancePresets';
import MaintenanceView from './MaintenanceView';

interface RichMaintenanceEditorProps {
  template: MaintenanceTemplateKey;
  title: string;
  description: string;
  endTime: string;
  disabled?: boolean;
  onChange: (next: {
    template: MaintenanceTemplateKey;
    title: string;
    description: string;
    endTime: string;
  }) => void;
}

const RichMaintenanceEditor: React.FC<RichMaintenanceEditorProps> = ({
  template,
  title,
  description,
  endTime,
  disabled = false,
  onChange,
}) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const lastExternalHtmlRef = useRef<string>(description);
  const [showPreview, setShowPreview] = useState(false);

  // Sync DOM only when parent changes description externally (e.g. template pick or initial load)
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (description !== lastExternalHtmlRef.current && el.innerHTML !== description) {
      el.innerHTML = description || '';
      lastExternalHtmlRef.current = description;
    } else if (!el.innerHTML && description) {
      el.innerHTML = description;
      lastExternalHtmlRef.current = description;
    }
  }, [description]);

  const handleSelectTemplate = (tplKey: MaintenanceTemplateKey) => {
    if (disabled) return;
    const meta = MAINTENANCE_TEMPLATES.find((t) => t.key === tplKey);
    if (!meta) return;
    lastExternalHtmlRef.current = meta.defaultHtml;
    if (editorRef.current) {
      editorRef.current.innerHTML = meta.defaultHtml;
    }
    onChange({
      template: tplKey,
      title: meta.defaultTitle,
      description: meta.defaultHtml,
      endTime,
    });
  };

  const emitHtmlFromEditor = () => {
    if (!editorRef.current) return;
    const html = editorRef.current.innerHTML;
    lastExternalHtmlRef.current = html;
    onChange({
      template,
      title,
      description: html,
      endTime,
    });
  };

  const applyFormat = (command: string, value?: string) => {
    if (disabled) return;
    editorRef.current?.focus();
    try {
      document.execCommand(command, false, value);
    } catch {
      // Ignore unsupported execCommand calls
    }
    emitHtmlFromEditor();
  };

  const applyQuickOffsetMinutes = (mins: number | null) => {
    if (disabled) return;
    if (mins === null) {
      onChange({ template, title, description, endTime: '' });
      return;
    }
    const nextMs = Date.now() + mins * 60 * 1000;
    onChange({
      template,
      title,
      description,
      endTime: formatDateTimeLocalValue(nextMs),
    });
  };

  const parsedEndMs = parseMaintenanceEndTime(endTime);

  return (
    <div className="space-y-4">
      {/* Templates Row */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label>Quick Templates</Label>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onPress={() => setShowPreview((p) => !p)}
          >
            {showPreview ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
            {showPreview ? 'Hide Preview' : 'Preview Screen'}
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {MAINTENANCE_TEMPLATES.map((tpl) => {
            const isSelected = template === tpl.key;
            return (
              <Button
                key={tpl.key}
                type="button"
                size="sm"
                variant={isSelected ? 'primary' : 'secondary'}
                isDisabled={disabled}
                className="justify-start gap-2 px-3"
                onPress={() => handleSelectTemplate(tpl.key)}
              >
                <i className={`bi ${tpl.iconClass}`} />
                <span className="truncate text-xs">{tpl.label}</span>
              </Button>
            );
          })}
        </div>
      </div>

      {/* Custom Title */}
      <TextField isRequired fullWidth>
        <Label>Maintenance Title</Label>
        <Input
          variant="secondary"
          disabled={disabled}
          value={title}
          onChange={(e) =>
            onChange({ template, title: e.target.value, description, endTime })
          }
          placeholder="e.g. Scheduled Maintenance"
        />
      </TextField>

      {/* Rich Text Content Editor */}
      <div className="space-y-1.5">
        <Label>Rich Text Message</Label>
        <div className="overflow-hidden rounded-2xl bg-surface-secondary">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center gap-1 border-b border-separator/70 px-2.5 py-1.5">
            <Button
              type="button"
              isIconOnly
              size="sm"
              variant="ghost"
              isDisabled={disabled}
              aria-label="Bold"
              onPress={() => applyFormat('bold')}
            >
              <Bold className="size-3.5" />
            </Button>
            <Button
              type="button"
              isIconOnly
              size="sm"
              variant="ghost"
              isDisabled={disabled}
              aria-label="Italic"
              onPress={() => applyFormat('italic')}
            >
              <Italic className="size-3.5" />
            </Button>
            <Button
              type="button"
              isIconOnly
              size="sm"
              variant="ghost"
              isDisabled={disabled}
              aria-label="Underline"
              onPress={() => applyFormat('underline')}
            >
              <Underline className="size-3.5" />
            </Button>
            <Button
              type="button"
              isIconOnly
              size="sm"
              variant="ghost"
              isDisabled={disabled}
              aria-label="Bullet list"
              onPress={() => applyFormat('insertUnorderedList')}
            >
              <List className="size-3.5" />
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              isDisabled={disabled}
              aria-label="Highlight text in gold"
              onPress={() => applyFormat('foreColor', '#FACC15')}
            >
              <Palette className="size-3.5 text-warning" />
              <span className="text-[11px]">Gold</span>
            </Button>
            <Button
              type="button"
              isIconOnly
              size="sm"
              variant="ghost"
              isDisabled={disabled}
              aria-label="Clear formatting"
              onPress={() => applyFormat('removeFormat')}
            >
              <RemoveFormatting className="size-3.5" />
            </Button>
          </div>

          <div
            ref={editorRef}
            contentEditable={!disabled}
            suppressContentEditableWarning
            onInput={emitHtmlFromEditor}
            className="min-h-[104px] w-full px-3.5 py-2.5 text-sm leading-relaxed text-foreground outline-none empty:before:text-muted empty:before:content-['Write_custom_maintenance_details...']"
          />
        </div>
      </div>

      {/* Estimated Comeback Countdown Picker */}
      <div className="space-y-2 rounded-2xl bg-surface-secondary/70 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Clock className="size-3.5 text-warning" />
            <span>Estimated Comeback Countdown</span>
          </div>
          {parsedEndMs ? (
            <Chip size="sm" variant="soft" color="warning">
              Countdown Active
            </Chip>
          ) : (
            <Chip size="sm" variant="soft" color="default">
              No Timer
            </Chip>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { label: '+15m', mins: 15 },
            { label: '+30m', mins: 30 },
            { label: '+1h', mins: 60 },
            { label: '+2h', mins: 120 },
            { label: '+6h', mins: 360 },
          ].map((preset) => (
            <Button
              key={preset.label}
              type="button"
              size="sm"
              variant="tertiary"
              isDisabled={disabled}
              onPress={() => applyQuickOffsetMinutes(preset.mins)}
            >
              {preset.label}
            </Button>
          ))}
          {endTime && (
            <Button
              type="button"
              size="sm"
              variant="danger-soft"
              isDisabled={disabled}
              onPress={() => applyQuickOffsetMinutes(null)}
            >
              Clear
            </Button>
          )}
        </div>

        <Input
          type="datetime-local"
          variant="secondary"
          disabled={disabled}
          value={endTime}
          onChange={(e) =>
            onChange({ template, title, description, endTime: e.target.value })
          }
          aria-label="Estimated comeback date and time"
        />
      </div>

      {showPreview && (
        <div className="overflow-hidden rounded-2xl shadow-lg">
          <MaintenanceView
            template={template}
            title={title}
            description={description}
            endTime={endTime}
            preview
          />
        </div>
      )}
    </div>
  );
};

export default RichMaintenanceEditor;
