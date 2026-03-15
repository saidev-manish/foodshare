import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Input } from '@/components/ui/input';
import { CalendarIcon, Clock } from 'lucide-react';
import { format, parse } from 'date-fns';

interface DateTimePickerProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

export function DateTimePicker({ value, onChange, placeholder = 'Select date and time' }: DateTimePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [showTime, setShowTime] = useState(false);

  // Parse the datetime-local format (YYYY-MM-DDTHH:mm)
  const parseDateTime = (val: string) => {
    if (!val) return { date: new Date(), time: '12:00' };
    try {
      const [datePart, timePart] = val.split('T');
      const date = parse(datePart, 'yyyy-MM-dd', new Date());
      return { date, time: timePart || '12:00' };
    } catch {
      return { date: new Date(), time: '12:00' };
    }
  };

  const { date, time } = parseDateTime(value);

  const handleDateSelect = (selectedDate: Date | undefined) => {
    if (!selectedDate) return;
    const [hours, minutes] = time.split(':');
    selectedDate.setHours(parseInt(hours), parseInt(minutes));
    const formatted = format(selectedDate, "yyyy-MM-dd'T'HH:mm");
    onChange(formatted);
    setShowTime(true);
  };

  const handleTimeChange = (newTime: string) => {
    const [hours, minutes] = newTime.split(':');
    const newDate = new Date(date);
    newDate.setHours(parseInt(hours), parseInt(minutes));
    const formatted = format(newDate, "yyyy-MM-dd'T'HH:mm");
    onChange(formatted);
  };

  const displayValue = value
    ? format(date, 'MMM dd, yyyy') + ' ' + time
    : placeholder;

  return (
    <div className="flex gap-2">
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            className="w-full justify-start text-left font-normal"
          >
            <CalendarIcon className="mr-2 h-4 w-4" />
            {displayValue}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          {!showTime ? (
            <div className="p-3">
              <Calendar
                mode="single"
                selected={date}
                onSelect={handleDateSelect}
                disabled={(date) => date < new Date(new Date().setHours(0, 0, 0, 0))}
              />
            </div>
          ) : (
            <div className="p-4 space-y-4">
              <div>
                <label className="text-sm font-medium">Time</label>
                <div className="flex items-center gap-2 mt-2">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                  <Input
                    type="time"
                    value={time}
                    onChange={(e) => handleTimeChange(e.target.value)}
                    className="flex-1"
                  />
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowTime(false)}
                  className="flex-1"
                >
                  Back
                </Button>
                <Button
                  size="sm"
                  onClick={() => setIsOpen(false)}
                  className="flex-1"
                >
                  Done
                </Button>
              </div>
            </div>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}
