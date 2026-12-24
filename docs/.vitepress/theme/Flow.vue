<template>
  <div class="flow" role="img" aria-label="Speech goes to an engine. Skiptype checks each value against the source, the schema and the form. The values are written to the form, after a person has checked them if you ask for that.">
    <div class="col">
      <b>Voice</b>
      <span>The phone's recognizer</span><span>Your own</span>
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
      <b>Your form</b>
      <span>Filled at once</span><span>Or checked first</span><span>Undo in one tap</span>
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
