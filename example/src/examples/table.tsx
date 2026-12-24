import { type JSX, useState } from 'react';
import { fromState } from 'react-native-skiptype';
import type { z } from 'zod';
import { Card, ChoiceRow, NumberRow, Screen, SwitchRow, TextRow } from './parts';
import { TRY, tableSchema } from './schemas';
import { useExample } from './use-example';

type Booking = Partial<z.infer<typeof tableSchema>>;

/** The smallest setup: plain React state, filled at once. */
export function TableScreen(): JSX.Element {
  const [booking, setBooking] = useState<Booking>({});
  const skiptype = useExample({ schema: tableSchema, form: fromState(booking, setBooking) });
  const { seating, occasion } = tableSchema.shape;

  return (
    <Screen
      controller={skiptype}
      about="Uses plain React state. Speak again to change your mind."
      say={TRY.table}
      onClear={() => setBooking({})}
    >
      <Card>
        <TextRow
          label="Name"
          value={booking.name}
          onChange={(name) => setBooking({ ...booking, name })}
        />
        <NumberRow
          label="Guests"
          value={booking.guests}
          onChange={(guests) => setBooking({ ...booking, guests })}
        />
        <TextRow
          label="Date"
          placeholder="YYYY-MM-DD"
          value={booking.date}
          onChange={(date) => setBooking({ ...booking, date })}
        />
        <TextRow
          label="Time"
          placeholder="HH:MM"
          value={booking.time}
          onChange={(time) => setBooking({ ...booking, time })}
        />
      </Card>
      <Card>
        <ChoiceRow
          label="Seating"
          options={seating.unwrap().options}
          value={booking.seating}
          onToggle={(option, on) => setBooking({ ...booking, seating: on ? option : undefined })}
        />
        <ChoiceRow
          label="Occasion"
          options={occasion.unwrap().options}
          value={booking.occasion}
          onToggle={(option, on) => setBooking({ ...booking, occasion: on ? option : undefined })}
        />
        <SwitchRow
          label="High chair"
          value={booking.highChair}
          onChange={(highChair) => setBooking({ ...booking, highChair })}
        />
        <TextRow
          label="Requests"
          value={booking.requests}
          onChange={(requests) => setBooking({ ...booking, requests })}
        />
      </Card>
    </Screen>
  );
}
