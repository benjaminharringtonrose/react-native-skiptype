<template>
  <div class="flow" role="img" aria-label="Voice, photos and text go to an engine. Skiptype checks each value against the source, the schema and the form. The user reviews, and the values are written to the form.">
    <div class="col">
      <b>Sources</b>
      <span>Voice</span><span>Photo</span><span>Text</span>
    </div>
    <i aria-hidden="true">→</i>
    <div class="col">
      <b>Engine</b>
      <span>On the phone</span><span>Your server</span><span>Your own</span>
    </div>
    <i aria-hidden="true">→</i>
    <div class="col core">
      <b>Skiptype checks</b>
      <span>Was it really said?</span><span>Does the schema allow it?</span><span>Does it replace something?</span>
    </div>
    <i aria-hidden="true">→</i>
    <div class="col">
      <b>Person</b>
      <span>Reviews</span><span>Edits</span><span>Fills the form</span>
    </div>
  </div>
</template>

<style scoped>
.flow {
  display: grid;
  grid-template-columns: 1fr auto 1fr auto 1.35fr auto 1fr;
  align-items: center;
  gap: 10px;
  margin: 28px 0;
}
.col {
  display: grid;
  gap: 6px;
  align-self: stretch;
  align-content: start;
  padding: 14px;
  border: 1px solid var(--sk-border);
  border-radius: 14px;
  background: var(--sk-surface);
  font-size: 14px;
  line-height: 1.35;
}
.core {
  border: 2px solid var(--vp-c-brand-1);
}
.col span {
  padding: 6px 9px;
  border-radius: 8px;
  background: var(--sk-sunken);
}
i {
  color: var(--vp-c-text-2);
  font-style: normal;
}
@media (max-width: 760px) {
  .flow {
    grid-template-columns: 1fr;
  }
  i {
    transform: rotate(90deg);
    justify-self: center;
  }
}
</style>
