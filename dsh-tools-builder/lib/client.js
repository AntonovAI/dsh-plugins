window.__ModuleLoader__.load({id:'dsh-tools-builder',factory:require=>{var module={exports:{}};var exports=module.exports;
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name2 in all)
    __defProp(target, name2, { get: all[name2], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.tsx
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject,
  name: () => name
});
module.exports = __toCommonJS(index_exports);
var import_react8 = require("react");

// locale/en.json
var en_default = {
  meta: {
    title: "Tools builder",
    description: "Build versioned tools in the right sidebar and explicitly publish them for DSH agents."
  },
  messages: {
    environment: "Environment",
    environmentAlias: "Name in tool",
    environmentSource: "DSH variable",
    environmentPick: "Choose a variable",
    addEnvironment: "Add variable",
    environmentDuplicate: "Duplicate name",
    environmentAliasInvalid: "Enter a valid variable name",
    saveTemplate: "Save template",
    templateSaved: "Template saved",
    templateMenu: "Template",
    templateBack: "Back",
    noTemplates: "No templates",
    templateNameTaken: "Template name taken",
    templateName: "Template name",
    deleteTemplate: "Delete template",
    templateDeleteHint: "Steps already inserted will remain",
    title: "Tools builder",
    guideDescription: "Create and publish reusable tools",
    description: "Description",
    refresh: "Refresh",
    source: "Source workspace",
    sourceWorkspace: "Workspace",
    connectedTo: "Tools Builder is connected to",
    sourceUnset: "No workspace is selected for Tools Builder.",
    changeInSettings: "You can change the workspace in plugin settings",
    recoverDraft: "Unsaved draft \u2014 read only",
    recoverDraftHint: "The source has changed. Copy what you need before refreshing or switching sources.",
    sourceNone: "No source",
    toolName: "Name",
    modelSelectionError: "Select a provider and model.",
    modelLimitsError: "Temperature must be between 0 and 2, and the token limit must be a positive integer.",
    catalogUnavailable: "Unavailable in catalog",
    modelDefault: "Default",
    toolSettings: "Tool",
    limitsSettings: "Settings",
    stepIoKiB: "Step input / output limit, KiB",
    resultKiB: "Tool output limit, KiB",
    memoryKiB: "Run memory limit, KiB",
    maxOperations: "Run step limit",
    maxLoopIterations: "Loop iteration limit",
    stepTimeoutSeconds: "Step timeout, sec",
    runTimeoutSeconds: "Run timeout, sec",
    outputDirectory: "Write folder",
    previewFile: "Preview current version JSON",
    renameTitle: "Rename",
    renameWarning: "All versions and logs will move. Calls to the old name will not be updated, and the new name will not be published automatically.",
    renameOff: "Turn publication off to rename the tool.",
    parameterNamesError: "Parameter names must be valid and unique.",
    sourceWarning: "All publications from the current source will be turned off. Files will stay in place.",
    confirm: "Confirm",
    cancel: "Cancel",
    retry: "Retry",
    close: "Close",
    noSource: "Choose a registered workspace to get started.",
    otherSession: "Open a session in the connected workspace to edit tools.",
    tool: "Tool",
    chooseTool: "Choose tool",
    newTool: "New tool name",
    createAction: "Create",
    duplicateAction: "Duplicate",
    createDiscardHint: "The current draft is discarded only if creation succeeds. Duplication uses the saved version.",
    create: "Create v1",
    version: "Version",
    createVersion: "Create version from saved file",
    active: "Active version",
    off: "Off",
    available: "Available to agents",
    snapshotHint: "Saving a draft does not change the active version. To replace it, turn the tool off, select a version, and turn it on again.",
    unsaved: "Unsaved changes",
    discard: "Discard unsaved changes?",
    save: "Save",
    file: "Open file",
    log: "Open log",
    logError: "Could not finish saving the log",
    trialStep: "Step",
    stepNotRun: "No step result",
    trial: "Trial run",
    run: "Run",
    stop: "Stop",
    pipeline: "Whole pipeline",
    step: "Step",
    variables: "Step variables (text)",
    argument: "Argument",
    include: "Include",
    report: "Trial result",
    metadata: "Tool description",
    parameters: "Parameters",
    steps: "Pipeline",
    result: "Result",
    name: "Name",
    type: "Type",
    required: "Required",
    addParameter: "Add parameter",
    addStep: "Add step",
    remove: "Remove",
    up: "Move up",
    down: "Move down",
    script: "Code",
    text: "Text",
    model: "Model",
    loop: "Loop",
    if: "If / Else",
    output: "Output variable",
    bash: "Bash source",
    bashHint: "Use {{ name }} as a separate shell word. Writes are restricted to the selected folder. Review code before running.",
    stdin: "Standard input (optional data template, not Bash code)",
    provider: "Provider ID",
    modelId: "Model ID",
    user: "User prompt",
    system: "System prompt",
    temperature: "Temperature",
    maxTokens: "Max tokens",
    stopSequences: "Stop sequences (one per line)",
    reasoningEffort: "Reasoning effort",
    input: "Input template",
    item: "Iteration variable",
    template: "Result template",
    operator: "Operator",
    operand: "Compare with",
    then: "Then",
    otherwise: "Else",
    target: "Target tool name",
    chat: "Chat",
    chatMessage: "Message",
    chatWorkspace: "Workspace",
    chatInherit: "Inherit tool destination",
    chatDefaultWorkspace: "Default Chat workspace",
    chatDefaultSession: "Default Chat session",
    chatSession: "Session",
    chatUntitledSession: "Untitled",
    chatUnavailableSession: "Session unavailable",
    chatNewSession: "New session",
    stepTimeout: "Step timeout, sec",
    chooseChatSession: "Choose a destination session.",
    chatMissingDefault: "Choose a Chat workspace and session here or in the version defaults.",
    chatTrialOnly: "Chat is available in editor trials only on this version of DSH.",
    argumentFields: "Fields",
    argumentUnset: "Unset value",
    argumentsRequireJson: "These arguments can only be edited as JSON.",
    noToolArguments: "This tool takes no arguments.",
    invalidArgumentFields: "Correct the input or discard the edit.",
    discardArgumentEdits: "Discard invalid input",
    argsJson: "JSON arguments",
    invalidArgsJson: "Enter a valid JSON object.",
    addValue: "Add value",
    value: "Value",
    equals: "Equals",
    "not-equals": "Not equal",
    "is-empty": "Empty",
    "not-empty": "Not empty",
    "starts-with": "Starts with",
    "ends-with": "Ends with",
    contains: "Contains",
    "not-contains": "Does not contain",
    regex: "Regex",
    regexOperand: "Regular expression",
    string: "String",
    boolean: "Boolean",
    number: "Number",
    integer: "Integer",
    object: "Object",
    array: "Array",
    null: "Null",
    success: "Success",
    error: "Error",
    timeout: "Timed out",
    cancelled: "Cancelled",
    running: "Running",
    complete: "Completed",
    failed: "Failed",
    skipped: "Skipped",
    truncated: "Some events were omitted from the preview.",
    openStepResults: "Open the pipeline and step cards to see their results.",
    iteration: "Iteration",
    emptyOutput: "Empty output",
    previewTruncated: "Output preview truncated.",
    busy: "Working\u2026",
    noTools: "No working versions yet.",
    noFile: "The working file is missing.",
    copySaved: "The new version is copied from disk.",
    logsWarning: "Trials write input, definitions and output to a workspace log. Do not use secrets in trial data.",
    invalidArgument: "Enter a valid argument name.",
    duplicateArgument: "This name is already in use.",
    fixArguments: "Fix the argument names before saving.",
    discardTitle: "Discard changes",
    changeSource: "Change source",
    disconnectSource: "Disconnect source",
    deleteBranch: "Delete branch",
    testStep: "Test",
    testValue: "Test value",
    testValueString: "Text, can span multiple lines",
    testValueNumber: "Number, for example 3.14",
    testValueInteger: "Integer, for example 42",
    testValueBoolean: "Choose true or false",
    testValueArray: "JSON array, for example [1, 2]",
    testValueObject: 'JSON object, for example {"name": "Anna"}',
    trialSize: "The draft and previous test results exceed the request size limit.",
    toolArgumentsHint: "External targets get plain text for string arguments and JSON for the rest. A test actually calls the tool.",
    arrayItem: "Array item",
    objectFields: "Object fields",
    deleteDraftHint: "The saved version will not change.",
    deleteBranchHint: "All nested elements will also be removed. The saved version will not change.",
    modelChoices: "Choose from the list or enter an ID manually.",
    manualModel: "This ID is not in the list. You can keep it as a manual value.",
    temperatureHint: "From 0 to 2.",
    maxTokensHint: "A positive whole number.",
    loopBody: "Loop steps",
    toolNameTaken: "This name is already in use.",
    toolNameHint: "Up to 64 lowercase letters, digits or underscores. Start with a letter; run_code is reserved.",
    invalidInput: "Invalid input",
    cancelling: "Cancelling\u2026",
    settingsChats: "Chats",
    settingsFallback: "Fallback model",
    settingsData: "Data",
    settingsOperations: "Operations",
    settingsTimeouts: "Timeouts",
    settingsFiles: "Files",
    chatNone: "Not selected",
    chooseFolder: "Choose folder",
    defaultFolder: "Default folder",
    folderUp: "Up one level",
    folderError: "Could not read the folder.",
    browseSource: "Browse from source",
    folderTruncated: "Some folders are not shown.",
    choose: "Choose"
  }
};

// locale/ru.json
var ru_default = {
  meta: {
    title: "\u041A\u043E\u043D\u0441\u0442\u0440\u0443\u043A\u0442\u043E\u0440 \u0438\u043D\u0441\u0442\u0440\u0443\u043C\u0435\u043D\u0442\u043E\u0432",
    description: "\u0421\u043E\u0437\u0434\u0430\u0432\u0430\u0439\u0442\u0435 \u0432 \u043F\u0440\u0430\u0432\u043E\u0439 \u043F\u0430\u043D\u0435\u043B\u0438 \u0438 \u044F\u0432\u043D\u043E \u043F\u0443\u0431\u043B\u0438\u043A\u0443\u0439\u0442\u0435 \u0432\u0435\u0440\u0441\u0438\u043E\u043D\u043D\u044B\u0435 \u0438\u043D\u0441\u0442\u0440\u0443\u043C\u0435\u043D\u0442\u044B \u0434\u043B\u044F \u0430\u0433\u0435\u043D\u0442\u043E\u0432 DSH."
  },
  messages: {
    environment: "\u041E\u043A\u0440\u0443\u0436\u0435\u043D\u0438\u0435",
    environmentAlias: "\u0418\u043C\u044F \u0432 \u0438\u043D\u0441\u0442\u0440\u0443\u043C\u0435\u043D\u0442\u0435",
    environmentSource: "\u041F\u0435\u0440\u0435\u043C\u0435\u043D\u043D\u0430\u044F DSH",
    environmentPick: "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u043F\u0435\u0440\u0435\u043C\u0435\u043D\u043D\u0443\u044E",
    addEnvironment: "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u043F\u0435\u0440\u0435\u043C\u0435\u043D\u043D\u0443\u044E",
    environmentDuplicate: "\u0418\u043C\u044F \u0443\u0436\u0435 \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0435\u0442\u0441\u044F",
    environmentAliasInvalid: "\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u0434\u043E\u043F\u0443\u0441\u0442\u0438\u043C\u043E\u0435 \u0438\u043C\u044F \u043F\u0435\u0440\u0435\u043C\u0435\u043D\u043D\u043E\u0439",
    saveTemplate: "\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0448\u0430\u0431\u043B\u043E\u043D",
    templateSaved: "\u0428\u0430\u0431\u043B\u043E\u043D \u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D",
    templateMenu: "\u0428\u0430\u0431\u043B\u043E\u043D",
    templateBack: "\u041D\u0430\u0437\u0430\u0434",
    noTemplates: "\u041D\u0435\u0442 \u0448\u0430\u0431\u043B\u043E\u043D\u043E\u0432",
    templateNameTaken: "\u0418\u043C\u044F \u0448\u0430\u0431\u043B\u043E\u043D\u0430 \u0437\u0430\u043D\u044F\u0442\u043E",
    templateName: "\u0418\u043C\u044F \u0448\u0430\u0431\u043B\u043E\u043D\u0430",
    deleteTemplate: "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0448\u0430\u0431\u043B\u043E\u043D",
    templateDeleteHint: "\u0423\u0436\u0435 \u0432\u0441\u0442\u0430\u0432\u043B\u0435\u043D\u043D\u044B\u0435 \u0448\u0430\u0433\u0438 \u043E\u0441\u0442\u0430\u043D\u0443\u0442\u0441\u044F",
    title: "\u041A\u043E\u043D\u0441\u0442\u0440\u0443\u043A\u0442\u043E\u0440 \u0438\u043D\u0441\u0442\u0440\u0443\u043C\u0435\u043D\u0442\u043E\u0432",
    guideDescription: "\u0421\u043E\u0437\u0434\u0430\u043D\u0438\u0435 \u0438 \u043F\u0443\u0431\u043B\u0438\u043A\u0430\u0446\u0438\u044F \u0438\u043D\u0441\u0442\u0440\u0443\u043C\u0435\u043D\u0442\u043E\u0432",
    description: "\u041E\u043F\u0438\u0441\u0430\u043D\u0438\u0435",
    refresh: "\u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C",
    source: "\u0420\u0430\u0431\u043E\u0447\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C \u2014 \u0438\u0441\u0442\u043E\u0447\u043D\u0438\u043A",
    sourceWorkspace: "\u0420\u0430\u0431\u043E\u0447\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C",
    connectedTo: "\u041A\u043E\u043D\u0441\u0442\u0440\u0443\u043A\u0442\u043E\u0440 \u0438\u043D\u0441\u0442\u0440\u0443\u043C\u0435\u043D\u0442\u043E\u0432 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D \u043A",
    sourceUnset: "\u0420\u0430\u0431\u043E\u0447\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C \u043A\u043E\u043D\u0441\u0442\u0440\u0443\u043A\u0442\u043E\u0440\u0430 \u043D\u0435 \u0432\u044B\u0431\u0440\u0430\u043D\u0430.",
    changeInSettings: "\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0440\u0430\u0431\u043E\u0447\u0443\u044E \u043E\u0431\u043B\u0430\u0441\u0442\u044C \u043C\u043E\u0436\u043D\u043E \u0432 \u043D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0430\u0445 \u043F\u043B\u0430\u0433\u0438\u043D\u0430",
    recoverDraft: "\u041D\u0435\u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D\u043D\u044B\u0439 \u0447\u0435\u0440\u043D\u043E\u0432\u0438\u043A \u2014 \u0442\u043E\u043B\u044C\u043A\u043E \u0434\u043B\u044F \u0447\u0442\u0435\u043D\u0438\u044F",
    recoverDraftHint: "\u0418\u0441\u0442\u043E\u0447\u043D\u0438\u043A \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0441\u044F. \u0421\u043A\u043E\u043F\u0438\u0440\u0443\u0439\u0442\u0435 \u043D\u0443\u0436\u043D\u044B\u0435 \u0434\u0430\u043D\u043D\u044B\u0435 \u0434\u043E \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u044F \u0438\u043B\u0438 \u0441\u043C\u0435\u043D\u044B \u0438\u0441\u0442\u043E\u0447\u043D\u0438\u043A\u0430.",
    sourceNone: "\u0411\u0435\u0437 \u0438\u0441\u0442\u043E\u0447\u043D\u0438\u043A\u0430",
    toolName: "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435",
    modelSelectionError: "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u043F\u0440\u043E\u0432\u0430\u0439\u0434\u0435\u0440\u0430 \u0438 \u043C\u043E\u0434\u0435\u043B\u044C.",
    modelLimitsError: "\u0422\u0435\u043C\u043F\u0435\u0440\u0430\u0442\u0443\u0440\u0430 \u0434\u043E\u043B\u0436\u043D\u0430 \u0431\u044B\u0442\u044C \u043E\u0442 0 \u0434\u043E 2, \u043C\u0430\u043A\u0441\u0438\u043C\u0443\u043C \u0442\u043E\u043A\u0435\u043D\u043E\u0432 \u2014 \u043F\u043E\u043B\u043E\u0436\u0438\u0442\u0435\u043B\u044C\u043D\u043E\u0435 \u0446\u0435\u043B\u043E\u0435.",
    catalogUnavailable: "\u041D\u0435\u0442 \u0432 \u043A\u0430\u0442\u0430\u043B\u043E\u0433\u0435",
    modelDefault: "\u041F\u043E \u0443\u043C\u043E\u043B\u0447\u0430\u043D\u0438\u044E",
    toolSettings: "\u0418\u043D\u0441\u0442\u0440\u0443\u043C\u0435\u043D\u0442",
    limitsSettings: "\u041D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438",
    stepIoKiB: "\u041B\u0438\u043C\u0438\u0442 \u0432\u0445\u043E\u0434\u0430 / \u0432\u044B\u0445\u043E\u0434\u0430 \u0448\u0430\u0433\u0430, \u041A\u0438\u0411",
    resultKiB: "\u041B\u0438\u043C\u0438\u0442 \u0432\u044B\u0445\u043E\u0434\u0430 \u0438\u043D\u0441\u0442\u0440\u0443\u043C\u0435\u043D\u0442\u0430, \u041A\u0438\u0411",
    memoryKiB: "\u041B\u0438\u043C\u0438\u0442 \u043F\u0430\u043C\u044F\u0442\u0438 \u043F\u0440\u043E\u0433\u043E\u043D\u0430, \u041A\u0438\u0411",
    maxOperations: "\u041B\u0438\u043C\u0438\u0442 \u0448\u0430\u0433\u043E\u0432 \u043F\u0440\u043E\u0433\u043E\u043D\u0430, \u0435\u0434",
    maxLoopIterations: "\u041B\u0438\u043C\u0438\u0442 \u0438\u0442\u0435\u0440\u0430\u0446\u0438\u0439 \u0446\u0438\u043A\u043B\u0430, \u0435\u0434",
    stepTimeoutSeconds: "\u0422\u0430\u0439\u043C\u0430\u0443\u0442 \u0448\u0430\u0433\u0430, \u0441\u0435\u043A",
    runTimeoutSeconds: "\u0422\u0430\u0439\u043C\u0430\u0443\u0442 \u043F\u0440\u043E\u0433\u043E\u043D\u0430, \u0441\u0435\u043A",
    outputDirectory: "\u041F\u0430\u043F\u043A\u0430 \u0434\u043B\u044F \u0437\u0430\u043F\u0438\u0441\u0438",
    previewFile: "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C JSON \u0442\u0435\u043A\u0443\u0449\u0435\u0439 \u0432\u0435\u0440\u0441\u0438\u0438",
    renameTitle: "\u041F\u0435\u0440\u0435\u0438\u043C\u0435\u043D\u043E\u0432\u0430\u0442\u044C",
    renameWarning: "\u0412\u0441\u0435 \u0432\u0435\u0440\u0441\u0438\u0438 \u0438 \u0436\u0443\u0440\u043D\u0430\u043B\u044B \u043F\u0435\u0440\u0435\u0435\u0434\u0443\u0442. \u0412\u044B\u0437\u043E\u0432\u044B \u043F\u043E \u043F\u0440\u0435\u0436\u043D\u0435\u043C\u0443 \u0438\u043C\u0435\u043D\u0438 \u043D\u0435 \u043E\u0431\u043D\u043E\u0432\u044F\u0442\u0441\u044F, \u043D\u043E\u0432\u043E\u0435 \u0438\u043C\u044F \u043D\u0435 \u0431\u0443\u0434\u0435\u0442 \u043E\u043F\u0443\u0431\u043B\u0438\u043A\u043E\u0432\u0430\u043D\u043E \u0430\u0432\u0442\u043E\u043C\u0430\u0442\u0438\u0447\u0435\u0441\u043A\u0438.",
    renameOff: "\u0412\u044B\u043A\u043B\u044E\u0447\u0438\u0442\u0435 \u043F\u0443\u0431\u043B\u0438\u043A\u0430\u0446\u0438\u044E, \u0447\u0442\u043E\u0431\u044B \u043F\u0435\u0440\u0435\u0438\u043C\u0435\u043D\u043E\u0432\u0430\u0442\u044C \u0438\u043D\u0441\u0442\u0440\u0443\u043C\u0435\u043D\u0442.",
    parameterNamesError: "\u0418\u043C\u0435\u043D\u0430 \u043F\u0430\u0440\u0430\u043C\u0435\u0442\u0440\u043E\u0432 \u0434\u043E\u043B\u0436\u043D\u044B \u0431\u044B\u0442\u044C \u0434\u043E\u043F\u0443\u0441\u0442\u0438\u043C\u044B\u043C\u0438 \u0438 \u0443\u043D\u0438\u043A\u0430\u043B\u044C\u043D\u044B\u043C\u0438.",
    sourceWarning: "\u0412\u0441\u0435 \u043F\u0443\u0431\u043B\u0438\u043A\u0430\u0446\u0438\u0438 \u0442\u0435\u043A\u0443\u0449\u0435\u0433\u043E \u0438\u0441\u0442\u043E\u0447\u043D\u0438\u043A\u0430 \u0431\u0443\u0434\u0443\u0442 \u0432\u044B\u043A\u043B\u044E\u0447\u0435\u043D\u044B. \u0424\u0430\u0439\u043B\u044B \u043E\u0441\u0442\u0430\u043D\u0443\u0442\u0441\u044F \u043D\u0430 \u043C\u0435\u0441\u0442\u0435.",
    confirm: "\u041F\u043E\u0434\u0442\u0432\u0435\u0440\u0434\u0438\u0442\u044C",
    cancel: "\u041E\u0442\u043C\u0435\u043D\u0430",
    retry: "\u041F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u044C",
    close: "\u0417\u0430\u043A\u0440\u044B\u0442\u044C",
    noSource: "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0437\u0430\u0440\u0435\u0433\u0438\u0441\u0442\u0440\u0438\u0440\u043E\u0432\u0430\u043D\u043D\u0443\u044E \u0440\u0430\u0431\u043E\u0447\u0443\u044E \u043E\u0431\u043B\u0430\u0441\u0442\u044C.",
    otherSession: "\u0414\u043B\u044F \u0440\u0435\u0434\u0430\u043A\u0442\u0438\u0440\u043E\u0432\u0430\u043D\u0438\u044F \u043E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \u0441\u0435\u0441\u0441\u0438\u044E \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0451\u043D\u043D\u043E\u0439 \u0440\u0430\u0431\u043E\u0447\u0435\u0439 \u043E\u0431\u043B\u0430\u0441\u0442\u0438.",
    tool: "\u0418\u043D\u0441\u0442\u0440\u0443\u043C\u0435\u043D\u0442",
    chooseTool: "\u0412\u044B\u0431\u0440\u0430\u0442\u044C \u0438\u043D\u0441\u0442\u0440\u0443\u043C\u0435\u043D\u0442",
    newTool: "\u0418\u043C\u044F \u043D\u043E\u0432\u043E\u0433\u043E \u0438\u043D\u0441\u0442\u0440\u0443\u043C\u0435\u043D\u0442\u0430",
    createAction: "\u0421\u043E\u0437\u0434\u0430\u0442\u044C",
    duplicateAction: "\u0414\u0443\u0431\u043B\u0438\u0440\u043E\u0432\u0430\u0442\u044C",
    createDiscardHint: "\u0422\u0435\u043A\u0443\u0449\u0438\u0439 \u0447\u0435\u0440\u043D\u043E\u0432\u0438\u043A \u0431\u0443\u0434\u0435\u0442 \u043E\u0442\u0431\u0440\u043E\u0448\u0435\u043D \u0442\u043E\u043B\u044C\u043A\u043E \u043F\u043E\u0441\u043B\u0435 \u0443\u0441\u043F\u0435\u0448\u043D\u043E\u0433\u043E \u0441\u043E\u0437\u0434\u0430\u043D\u0438\u044F. \u0414\u0443\u0431\u043B\u0438\u0440\u043E\u0432\u0430\u043D\u0438\u0435 \u0431\u0435\u0440\u0451\u0442 \u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D\u043D\u0443\u044E \u0432\u0435\u0440\u0441\u0438\u044E.",
    create: "\u0421\u043E\u0437\u0434\u0430\u0442\u044C v1",
    version: "\u0412\u0435\u0440\u0441\u0438\u044F",
    createVersion: "\u0421\u043E\u0437\u0434\u0430\u0442\u044C \u0432\u0435\u0440\u0441\u0438\u044E \u0438\u0437 \u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D\u043D\u043E\u0439",
    active: "\u0410\u043A\u0442\u0438\u0432\u043D\u0430\u044F \u0432\u0435\u0440\u0441\u0438\u044F",
    off: "\u0412\u044B\u043A\u043B\u044E\u0447\u0435\u043D",
    available: "\u0414\u043E\u0441\u0442\u0443\u043F\u0435\u043D \u0430\u0433\u0435\u043D\u0442\u0430\u043C",
    snapshotHint: "\u0421\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0438\u0435 \u043D\u0435 \u043C\u0435\u043D\u044F\u0435\u0442 \u0430\u043A\u0442\u0438\u0432\u043D\u0443\u044E \u0432\u0435\u0440\u0441\u0438\u044E. \u0427\u0442\u043E\u0431\u044B \u0437\u0430\u043C\u0435\u043D\u0438\u0442\u044C \u0435\u0451, \u0432\u044B\u043A\u043B\u044E\u0447\u0438\u0442\u0435 \u0438\u043D\u0441\u0442\u0440\u0443\u043C\u0435\u043D\u0442, \u0432\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0432\u0435\u0440\u0441\u0438\u044E \u0438 \u0432\u043A\u043B\u044E\u0447\u0438\u0442\u0435 \u0441\u043D\u043E\u0432\u0430.",
    unsaved: "\u041D\u0435\u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D\u043D\u044B\u0435 \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u044F",
    discard: "\u041E\u0442\u0431\u0440\u043E\u0441\u0438\u0442\u044C \u043D\u0435\u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D\u043D\u044B\u0435 \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u044F?",
    save: "\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C",
    file: "\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u0444\u0430\u0439\u043B",
    log: "\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u0436\u0443\u0440\u043D\u0430\u043B",
    logError: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0436\u0443\u0440\u043D\u0430\u043B \u0434\u043E \u043A\u043E\u043D\u0446\u0430",
    trialStep: "\u0428\u0430\u0433",
    stepNotRun: "\u041D\u0435\u0442 \u0440\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442\u0430 \u0448\u0430\u0433\u0430",
    trial: "\u041F\u0440\u043E\u0431\u043D\u044B\u0439 \u0437\u0430\u043F\u0443\u0441\u043A",
    run: "\u0417\u0430\u043F\u0443\u0441\u0442\u0438\u0442\u044C",
    stop: "\u041E\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u044C",
    pipeline: "\u0412\u0435\u0441\u044C \u043F\u0430\u0439\u043F\u043B\u0430\u0439\u043D",
    step: "\u0428\u0430\u0433",
    variables: "\u041F\u0435\u0440\u0435\u043C\u0435\u043D\u043D\u044B\u0435 \u0448\u0430\u0433\u0430 (\u0441\u0442\u0440\u043E\u043A\u0438)",
    argument: "\u0410\u0440\u0433\u0443\u043C\u0435\u043D\u0442",
    include: "\u041F\u0435\u0440\u0435\u0434\u0430\u0442\u044C",
    report: "\u0420\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442 \u043F\u0440\u043E\u0431\u044B",
    metadata: "\u041E\u043F\u0438\u0441\u0430\u043D\u0438\u0435 \u0438\u043D\u0441\u0442\u0440\u0443\u043C\u0435\u043D\u0442\u0430",
    parameters: "\u041F\u0430\u0440\u0430\u043C\u0435\u0442\u0440\u044B",
    steps: "\u041F\u0430\u0439\u043F\u043B\u0430\u0439\u043D",
    result: "\u0420\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442",
    name: "\u0418\u043C\u044F",
    type: "\u0422\u0438\u043F",
    required: "\u041E\u0431\u044F\u0437\u0430\u0442\u0435\u043B\u044C\u043D\u044B\u0439",
    addParameter: "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u043F\u0430\u0440\u0430\u043C\u0435\u0442\u0440",
    addStep: "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0448\u0430\u0433",
    remove: "\u0423\u0434\u0430\u043B\u0438\u0442\u044C",
    up: "\u041F\u0435\u0440\u0435\u043C\u0435\u0441\u0442\u0438\u0442\u044C \u0432\u0432\u0435\u0440\u0445",
    down: "\u041F\u0435\u0440\u0435\u043C\u0435\u0441\u0442\u0438\u0442\u044C \u0432\u043D\u0438\u0437",
    script: "\u041A\u043E\u0434",
    text: "\u0422\u0435\u043A\u0441\u0442",
    model: "\u041C\u043E\u0434\u0435\u043B\u044C",
    loop: "\u0426\u0438\u043A\u043B",
    if: "\u0415\u0441\u043B\u0438 / \u0418\u043D\u0430\u0447\u0435",
    output: "\u0412\u044B\u0445\u043E\u0434\u043D\u0430\u044F \u043F\u0435\u0440\u0435\u043C\u0435\u043D\u043D\u0430\u044F",
    bash: "\u041A\u043E\u0434 Bash",
    bashHint: "\u0418\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0439\u0442\u0435 {{ \u0438\u043C\u044F }} \u043A\u0430\u043A \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u043E\u0435 \u0441\u043B\u043E\u0432\u043E Bash. \u0417\u0430\u043F\u0438\u0441\u044C \u043E\u0433\u0440\u0430\u043D\u0438\u0447\u0435\u043D\u0430 \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u043E\u0439 \u043F\u0430\u043F\u043A\u043E\u0439. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043A\u043E\u0434 \u043F\u0435\u0440\u0435\u0434 \u0437\u0430\u043F\u0443\u0441\u043A\u043E\u043C.",
    stdin: "\u0421\u0442\u0430\u043D\u0434\u0430\u0440\u0442\u043D\u044B\u0439 \u0432\u0432\u043E\u0434 (\u043D\u0435\u043E\u0431\u044F\u0437\u0430\u0442\u0435\u043B\u044C\u043D\u044B\u0439 \u0448\u0430\u0431\u043B\u043E\u043D \u0434\u0430\u043D\u043D\u044B\u0445, \u043D\u0435 \u043A\u043E\u0434 Bash)",
    provider: "ID \u043F\u0440\u043E\u0432\u0430\u0439\u0434\u0435\u0440\u0430",
    modelId: "ID \u043C\u043E\u0434\u0435\u043B\u0438",
    user: "\u041F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u0435\u043B\u044C\u0441\u043A\u0438\u0439 \u043F\u0440\u043E\u043C\u043F\u0442",
    system: "\u0421\u0438\u0441\u0442\u0435\u043C\u043D\u044B\u0439 \u043F\u0440\u043E\u043C\u043F\u0442",
    temperature: "\u0422\u0435\u043C\u043F\u0435\u0440\u0430\u0442\u0443\u0440\u0430",
    maxTokens: "\u041C\u0430\u043A\u0441\u0438\u043C\u0443\u043C \u0442\u043E\u043A\u0435\u043D\u043E\u0432",
    stopSequences: "\u0421\u0442\u043E\u043F-\u043F\u043E\u0441\u043B\u0435\u0434\u043E\u0432\u0430\u0442\u0435\u043B\u044C\u043D\u043E\u0441\u0442\u0438 (\u043F\u043E \u043E\u0434\u043D\u043E\u0439 \u043D\u0430 \u0441\u0442\u0440\u043E\u043A\u0443)",
    reasoningEffort: "\u0423\u0440\u043E\u0432\u0435\u043D\u044C \u0440\u0430\u0441\u0441\u0443\u0436\u0434\u0435\u043D\u0438\u044F",
    input: "\u0412\u0445\u043E\u0434\u043D\u043E\u0439 \u0448\u0430\u0431\u043B\u043E\u043D",
    item: "\u041F\u0435\u0440\u0435\u043C\u0435\u043D\u043D\u0430\u044F \u0438\u0442\u0435\u0440\u0430\u0446\u0438\u0438",
    template: "\u0428\u0430\u0431\u043B\u043E\u043D \u0440\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442\u0430",
    operator: "\u041E\u043F\u0435\u0440\u0430\u0442\u043E\u0440",
    operand: "\u0421\u0440\u0430\u0432\u043D\u0438\u0442\u044C \u0441",
    then: "\u0422\u043E\u0433\u0434\u0430",
    otherwise: "\u0418\u043D\u0430\u0447\u0435",
    target: "\u0418\u043C\u044F \u0446\u0435\u043B\u0435\u0432\u043E\u0433\u043E \u0438\u043D\u0441\u0442\u0440\u0443\u043C\u0435\u043D\u0442\u0430",
    chat: "\u0427\u0430\u0442",
    chatMessage: "\u0421\u043E\u043E\u0431\u0449\u0435\u043D\u0438\u0435",
    chatWorkspace: "\u0420\u0430\u0431\u043E\u0447\u0435\u0435 \u043F\u0440\u043E\u0441\u0442\u0440\u0430\u043D\u0441\u0442\u0432\u043E",
    chatInherit: "\u041D\u0430\u0441\u043B\u0435\u0434\u043E\u0432\u0430\u0442\u044C \u0430\u0434\u0440\u0435\u0441\u0430\u0442 \u0438\u043D\u0441\u0442\u0440\u0443\u043C\u0435\u043D\u0442\u0430",
    chatDefaultWorkspace: "\u041F\u0440\u043E\u0441\u0442\u0440\u0430\u043D\u0441\u0442\u0432\u043E \u0447\u0430\u0442\u0430 \u043F\u043E \u0443\u043C\u043E\u043B\u0447\u0430\u043D\u0438\u044E",
    chatDefaultSession: "\u0421\u0435\u0441\u0441\u0438\u044F \u0447\u0430\u0442\u0430 \u043F\u043E \u0443\u043C\u043E\u043B\u0447\u0430\u043D\u0438\u044E",
    chatSession: "\u0421\u0435\u0441\u0441\u0438\u044F",
    chatUntitledSession: "\u0411\u0435\u0437 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u044F",
    chatUnavailableSession: "\u0421\u0435\u0441\u0441\u0438\u044F \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u0430",
    chatNewSession: "\u041D\u043E\u0432\u0430\u044F \u0441\u0435\u0441\u0441\u0438\u044F",
    stepTimeout: "\u0422\u0430\u0439\u043C\u0430\u0443\u0442 \u0448\u0430\u0433\u0430, \u0441\u0435\u043A",
    chooseChatSession: "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0446\u0435\u043B\u0435\u0432\u0443\u044E \u0441\u0435\u0441\u0441\u0438\u044E.",
    chatMissingDefault: "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u043F\u0440\u043E\u0441\u0442\u0440\u0430\u043D\u0441\u0442\u0432\u043E \u0438 \u0441\u0435\u0441\u0441\u0438\u044E \u0447\u0430\u0442\u0430 \u0437\u0434\u0435\u0441\u044C \u0438\u043B\u0438 \u0432 \u043D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0430\u0445 \u0432\u0435\u0440\u0441\u0438\u0438.",
    chatTrialOnly: "\u0412 \u044D\u0442\u043E\u0439 \u0432\u0435\u0440\u0441\u0438\u0438 DSH \xAB\u0427\u0430\u0442\xBB \u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D \u0442\u043E\u043B\u044C\u043A\u043E \u0432 \u043F\u0440\u043E\u0431\u0430\u0445 \u0440\u0435\u0434\u0430\u043A\u0442\u043E\u0440\u0430.",
    argumentFields: "\u041F\u043E\u043B\u044F",
    argumentUnset: "\u0423\u0431\u0440\u0430\u0442\u044C \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435",
    argumentsRequireJson: "\u042D\u0442\u0438 \u0430\u0440\u0433\u0443\u043C\u0435\u043D\u0442\u044B \u043C\u043E\u0436\u043D\u043E \u0440\u0435\u0434\u0430\u043A\u0442\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u0442\u043E\u043B\u044C\u043A\u043E \u0432 JSON.",
    noToolArguments: "\u0423 \u0438\u043D\u0441\u0442\u0440\u0443\u043C\u0435\u043D\u0442\u0430 \u043D\u0435\u0442 \u0430\u0440\u0433\u0443\u043C\u0435\u043D\u0442\u043E\u0432.",
    invalidArgumentFields: "\u0418\u0441\u043F\u0440\u0430\u0432\u044C\u0442\u0435 \u0432\u0432\u043E\u0434 \u0438\u043B\u0438 \u043E\u0442\u043C\u0435\u043D\u0438\u0442\u0435 \u043F\u0440\u0430\u0432\u043A\u0443.",
    discardArgumentEdits: "\u041E\u0442\u043C\u0435\u043D\u0438\u0442\u044C \u043D\u0435\u0432\u0430\u043B\u0438\u0434\u043D\u044B\u0439 \u0432\u0432\u043E\u0434",
    argsJson: "\u0410\u0440\u0433\u0443\u043C\u0435\u043D\u0442\u044B JSON",
    invalidArgsJson: "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 JSON-\u043E\u0431\u044A\u0435\u043A\u0442.",
    addValue: "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435",
    value: "\u0417\u043D\u0430\u0447\u0435\u043D\u0438\u0435",
    equals: "\u0420\u0430\u0432\u043D\u043E",
    "not-equals": "\u041D\u0435 \u0440\u0430\u0432\u043D\u043E",
    "is-empty": "\u041F\u0443\u0441\u0442\u043E",
    "not-empty": "\u041D\u0435 \u043F\u0443\u0441\u0442\u043E",
    "starts-with": "\u041D\u0430\u0447\u0438\u043D\u0430\u0435\u0442\u0441\u044F \u0441",
    "ends-with": "\u0417\u0430\u043A\u0430\u043D\u0447\u0438\u0432\u0430\u0435\u0442\u0441\u044F \u043D\u0430",
    contains: "\u0421\u043E\u0434\u0435\u0440\u0436\u0438\u0442",
    "not-contains": "\u041D\u0435 \u0441\u043E\u0434\u0435\u0440\u0436\u0438\u0442",
    regex: "Regex",
    regexOperand: "\u0420\u0435\u0433\u0443\u043B\u044F\u0440\u043D\u043E\u0435 \u0432\u044B\u0440\u0430\u0436\u0435\u043D\u0438\u0435",
    string: "\u0421\u0442\u0440\u043E\u043A\u0430",
    boolean: "\u041B\u043E\u0433\u0438\u0447\u0435\u0441\u043A\u043E\u0435",
    number: "\u0427\u0438\u0441\u043B\u043E",
    integer: "\u0426\u0435\u043B\u043E\u0435",
    object: "\u041E\u0431\u044A\u0435\u043A\u0442",
    array: "\u041C\u0430\u0441\u0441\u0438\u0432",
    null: "Null",
    success: "\u0423\u0441\u043F\u0435\u0448\u043D\u043E",
    error: "\u041E\u0448\u0438\u0431\u043A\u0430",
    timeout: "\u0418\u0441\u0442\u0435\u043A\u043B\u043E \u0432\u0440\u0435\u043C\u044F",
    cancelled: "\u041E\u0442\u043C\u0435\u043D\u0435\u043D\u043E",
    running: "\u0412\u044B\u043F\u043E\u043B\u043D\u044F\u0435\u0442\u0441\u044F",
    complete: "\u0417\u0430\u0432\u0435\u0440\u0448\u0451\u043D",
    failed: "\u041E\u0448\u0438\u0431\u043A\u0430",
    skipped: "\u041F\u0440\u043E\u043F\u0443\u0449\u0435\u043D",
    truncated: "\u041D\u0435\u043A\u043E\u0442\u043E\u0440\u044B\u0435 \u0441\u043E\u0431\u044B\u0442\u0438\u044F \u043D\u0435 \u0432\u043E\u0448\u043B\u0438 \u0432 \u043F\u0440\u0435\u0434\u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440.",
    openStepResults: "\u041E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \u0431\u043B\u043E\u043A \u0448\u0430\u0433\u043E\u0432 \u0438 \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0438, \u0447\u0442\u043E\u0431\u044B \u0443\u0432\u0438\u0434\u0435\u0442\u044C \u0438\u0445 \u0440\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442\u044B.",
    iteration: "\u0418\u0442\u0435\u0440\u0430\u0446\u0438\u044F",
    emptyOutput: "\u041F\u0443\u0441\u0442\u043E\u0439 \u0440\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442",
    previewTruncated: "\u041F\u0440\u0435\u0434\u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440 \u0440\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442\u0430 \u0441\u043E\u043A\u0440\u0430\u0449\u0451\u043D.",
    busy: "\u0412\u044B\u043F\u043E\u043B\u043D\u044F\u0435\u0442\u0441\u044F\u2026",
    noTools: "\u0420\u0430\u0431\u043E\u0447\u0438\u0445 \u0432\u0435\u0440\u0441\u0438\u0439 \u043F\u043E\u043A\u0430 \u043D\u0435\u0442.",
    noFile: "\u0420\u0430\u0431\u043E\u0447\u0438\u0439 \u0444\u0430\u0439\u043B \u043E\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0443\u0435\u0442.",
    copySaved: "\u0412 \u043D\u043E\u0432\u0443\u044E \u0432\u0435\u0440\u0441\u0438\u044E \u043A\u043E\u043F\u0438\u0440\u0443\u0435\u0442\u0441\u044F \u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D\u043D\u044B\u0439 \u0444\u0430\u0439\u043B.",
    logsWarning: "\u041F\u0440\u043E\u0431\u0430 \u0441\u043E\u0445\u0440\u0430\u043D\u044F\u0435\u0442 \u043E\u043F\u0440\u0435\u0434\u0435\u043B\u0435\u043D\u0438\u0435, \u0432\u0445\u043E\u0434\u044B \u0438 \u0440\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442\u044B \u0432 \u0440\u0430\u0431\u043E\u0447\u0435\u0439 \u043E\u0431\u043B\u0430\u0441\u0442\u0438. \u041D\u0435 \u0432\u0432\u043E\u0434\u0438\u0442\u0435 \u0441\u0435\u043A\u0440\u0435\u0442\u044B \u0432 \u0434\u0430\u043D\u043D\u044B\u0435 \u043F\u0440\u043E\u0431\u044B.",
    invalidArgument: "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u0434\u043E\u043F\u0443\u0441\u0442\u0438\u043C\u043E\u0435 \u0438\u043C\u044F \u0430\u0440\u0433\u0443\u043C\u0435\u043D\u0442\u0430.",
    duplicateArgument: "\u042D\u0442\u043E \u0438\u043C\u044F \u0443\u0436\u0435 \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0435\u0442\u0441\u044F.",
    fixArguments: "\u0418\u0441\u043F\u0440\u0430\u0432\u044C\u0442\u0435 \u0438\u043C\u0435\u043D\u0430 \u0430\u0440\u0433\u0443\u043C\u0435\u043D\u0442\u043E\u0432 \u043F\u0435\u0440\u0435\u0434 \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0438\u0435\u043C.",
    discardTitle: "\u041E\u0442\u0431\u0440\u043E\u0441\u0438\u0442\u044C \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u044F",
    changeSource: "\u0421\u043C\u0435\u043D\u0438\u0442\u044C \u0438\u0441\u0442\u043E\u0447\u043D\u0438\u043A",
    disconnectSource: "\u041E\u0442\u043A\u043B\u044E\u0447\u0438\u0442\u044C \u0438\u0441\u0442\u043E\u0447\u043D\u0438\u043A",
    deleteBranch: "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0432\u0435\u0442\u043A\u0443",
    testStep: "\u0422\u0435\u0441\u0442",
    testValue: "\u0417\u043D\u0430\u0447\u0435\u043D\u0438\u0435 \u0434\u043B\u044F \u0442\u0435\u0441\u0442\u0430",
    testValueString: "\u0422\u0435\u043A\u0441\u0442, \u043C\u043E\u0436\u043D\u043E \u0432 \u043D\u0435\u0441\u043A\u043E\u043B\u044C\u043A\u043E \u0441\u0442\u0440\u043E\u043A",
    testValueNumber: "\u0427\u0438\u0441\u043B\u043E, \u043D\u0430\u043F\u0440\u0438\u043C\u0435\u0440 3.14",
    testValueInteger: "\u0426\u0435\u043B\u043E\u0435 \u0447\u0438\u0441\u043B\u043E, \u043D\u0430\u043F\u0440\u0438\u043C\u0435\u0440 42",
    testValueBoolean: "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 true \u0438\u043B\u0438 false",
    testValueArray: "JSON-\u043C\u0430\u0441\u0441\u0438\u0432, \u043D\u0430\u043F\u0440\u0438\u043C\u0435\u0440 [1, 2]",
    testValueObject: 'JSON-\u043E\u0431\u044A\u0435\u043A\u0442, \u043D\u0430\u043F\u0440\u0438\u043C\u0435\u0440 {"name": "\u0410\u043D\u043D\u0430"}',
    trialSize: "\u0427\u0435\u0440\u043D\u043E\u0432\u0438\u043A \u0438 \u0440\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442\u044B \u043F\u0440\u0435\u0434\u044B\u0434\u0443\u0449\u0438\u0445 \u0442\u0435\u0441\u0442\u043E\u0432 \u043F\u0440\u0435\u0432\u044B\u0448\u0430\u044E\u0442 \u0434\u043E\u043F\u0443\u0441\u0442\u0438\u043C\u044B\u0439 \u0440\u0430\u0437\u043C\u0435\u0440.",
    toolArgumentsHint: "\u0412\u043D\u0435\u0448\u043D\u0438\u0435 \u0446\u0435\u043B\u0438 \u043F\u043E\u043B\u0443\u0447\u0430\u044E\u0442 \u0441\u0442\u0440\u043E\u043A\u0443 \u0434\u043B\u044F \u0441\u0442\u0440\u043E\u043A\u043E\u0432\u044B\u0445 \u0430\u0440\u0433\u0443\u043C\u0435\u043D\u0442\u043E\u0432 \u0438 JSON \u0434\u043B\u044F \u043E\u0441\u0442\u0430\u043B\u044C\u043D\u044B\u0445. \u0422\u0435\u0441\u0442 \u0432\u044B\u0437\u044B\u0432\u0430\u0435\u0442 \u0438\u043D\u0441\u0442\u0440\u0443\u043C\u0435\u043D\u0442 \u043F\u043E-\u043D\u0430\u0441\u0442\u043E\u044F\u0449\u0435\u043C\u0443.",
    arrayItem: "\u042D\u043B\u0435\u043C\u0435\u043D\u0442 \u043C\u0430\u0441\u0441\u0438\u0432\u0430",
    objectFields: "\u041F\u043E\u043B\u044F \u043E\u0431\u044A\u0435\u043A\u0442\u0430",
    deleteDraftHint: "\u0421\u043E\u0445\u0440\u0430\u043D\u0451\u043D\u043D\u0430\u044F \u0432\u0435\u0440\u0441\u0438\u044F \u043D\u0435 \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u0441\u044F.",
    deleteBranchHint: "\u0411\u0443\u0434\u0443\u0442 \u0443\u0434\u0430\u043B\u0435\u043D\u044B \u0438 \u0432\u0441\u0435 \u0432\u043B\u043E\u0436\u0435\u043D\u043D\u044B\u0435 \u044D\u043B\u0435\u043C\u0435\u043D\u0442\u044B. \u0421\u043E\u0445\u0440\u0430\u043D\u0451\u043D\u043D\u0430\u044F \u0432\u0435\u0440\u0441\u0438\u044F \u043D\u0435 \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u0441\u044F.",
    modelChoices: "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0438\u0437 \u0441\u043F\u0438\u0441\u043A\u0430 \u0438\u043B\u0438 \u0432\u0432\u0435\u0434\u0438\u0442\u0435 ID \u0432\u0440\u0443\u0447\u043D\u0443\u044E.",
    manualModel: "\u042D\u0442\u043E\u0433\u043E ID \u043D\u0435\u0442 \u0432 \u0441\u043F\u0438\u0441\u043A\u0435. \u041C\u043E\u0436\u043D\u043E \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0435\u0433\u043E \u0432\u0440\u0443\u0447\u043D\u0443\u044E.",
    temperatureHint: "\u041E\u0442 0 \u0434\u043E 2.",
    maxTokensHint: "\u041F\u043E\u043B\u043E\u0436\u0438\u0442\u0435\u043B\u044C\u043D\u043E\u0435 \u0446\u0435\u043B\u043E\u0435 \u0447\u0438\u0441\u043B\u043E.",
    loopBody: "\u0428\u0430\u0433\u0438 \u0446\u0438\u043A\u043B\u0430",
    toolNameTaken: "\u042D\u0442\u043E \u0438\u043C\u044F \u0443\u0436\u0435 \u0437\u0430\u043D\u044F\u0442\u043E.",
    toolNameHint: "\u0414\u043E 64 \u0437\u043D\u0430\u043A\u043E\u0432: \u0441\u0442\u0440\u043E\u0447\u043D\u044B\u0435 \u043B\u0430\u0442\u0438\u043D\u0441\u043A\u0438\u0435 \u0431\u0443\u043A\u0432\u044B, \u0446\u0438\u0444\u0440\u044B \u0438 _. \u041D\u0430\u0447\u043D\u0438\u0442\u0435 \u0441 \u0431\u0443\u043A\u0432\u044B; \u0438\u043C\u044F run_code \u0437\u0430\u0440\u0435\u0437\u0435\u0440\u0432\u0438\u0440\u043E\u0432\u0430\u043D\u043E.",
    invalidInput: "\u041D\u0435\u0432\u0435\u0440\u043D\u044B\u0439 \u0432\u0432\u043E\u0434",
    cancelling: "\u041E\u0442\u043C\u0435\u043D\u0430\u2026",
    settingsChats: "\u0427\u0430\u0442\u044B",
    settingsFallback: "\u0424\u043E\u043B\u043B\u0431\u0435\u043A-\u043C\u043E\u0434\u0435\u043B\u044C",
    settingsData: "\u0414\u0430\u043D\u043D\u044B\u0435",
    settingsOperations: "\u041E\u043F\u0435\u0440\u0430\u0446\u0438\u0438",
    settingsTimeouts: "\u0422\u0430\u0439\u043C\u0430\u0443\u0442\u044B",
    settingsFiles: "\u0424\u0430\u0439\u043B\u044B",
    chatNone: "\u041D\u0435 \u0432\u044B\u0431\u0440\u0430\u043D",
    chooseFolder: "\u0412\u044B\u0431\u0440\u0430\u0442\u044C \u043F\u0430\u043F\u043A\u0443",
    defaultFolder: "\u0421\u0442\u0430\u043D\u0434\u0430\u0440\u0442\u043D\u0430\u044F \u043F\u0430\u043F\u043A\u0430",
    folderUp: "\u041D\u0430 \u0443\u0440\u043E\u0432\u0435\u043D\u044C \u0432\u0432\u0435\u0440\u0445",
    folderError: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0440\u043E\u0447\u0438\u0442\u0430\u0442\u044C \u043F\u0430\u043F\u043A\u0443.",
    browseSource: "\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u0438\u0441\u0442\u043E\u0447\u043D\u0438\u043A",
    folderTruncated: "\u041F\u043E\u043A\u0430\u0437\u0430\u043D\u044B \u043D\u0435 \u0432\u0441\u0435 \u043F\u0430\u043F\u043A\u0438.",
    choose: "\u0412\u044B\u0431\u0440\u0430\u0442\u044C"
  }
};

// src/shared/pipeline.ts
var PACKAGE_ID = "dsh-tools-builder";
var COMPONENT_ID = "tools-builder";
var VARIABLE_PATTERN = String.raw`[\p{L}_][\p{L}\p{N}_]*`;
var variableName = new RegExp(`^(?:${VARIABLE_PATTERN})$`, "u");
var toolName = /^[a-z][a-z0-9_]{0,63}$/;
var validToolName = (name2) => toolName.test(name2) && name2 !== "run_code";
var VALUE_TYPES = ["string", "boolean", "number", "integer", "object", "array", "null"];
var OPERATORS = ["equals", "not-equals", "is-empty", "not-empty", "starts-with", "ends-with", "contains", "not-contains", "regex"];
var operatorUsesOperand = (operator) => operator !== "is-empty" && operator !== "not-empty";
var MAX_INPUT_BYTES = 4096 * 1024;
var MAX_ENVELOPE_BYTES = 64 * 1024 * 1024;
var MAX_TEXT_BYTES = 256 * 1024;
var MAX_DEPTH = 16;
var MAX_STEP_TIMEOUT_SECONDS = 2147483;
var environmentName = (name2) => name2.length > 0 && name2.length <= 256 && !/[=\u0000-\u001f\u007f]/u.test(name2);
function resolveChatDestination(local, fallback) {
  const selected = local.workspaceId !== void 0 || local.target !== void 0 ? local : fallback;
  if (!selected || typeof selected.workspaceId !== "string" || !selected.workspaceId || selected.workspaceId.length > 256) return void 0;
  const target = selected.target;
  if (!target || target.kind !== "new" && (target.kind !== "existing" || typeof target.sessionId !== "string" || !target.sessionId || target.sessionId.length > 256)) return void 0;
  return { workspaceId: selected.workspaceId, target };
}
function isRecord(value) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === null || proto === Object.prototype;
}
function messageOf(error) {
  return error instanceof Error ? error.message : String(error);
}

// src/client/SourceSettings.tsx
var import_react6 = require("react");

// src/shared/contract.ts
var API_PATH = "/api/tool-workshop/v1";

// src/client/editor.ts
var EditorError = class extends Error {
  status;
  constructor(message, status) {
    super(message);
    this.status = status;
  }
};
async function callEditor(action, fields, signal) {
  const response = await fetch(new URL(API_PATH.slice(1), document.baseURI), { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, ...fields }), signal });
  if (!response.headers.get("content-type")?.includes("application/json")) throw new Error(`DSH: HTTP ${response.status}`);
  const result = await response.json();
  if (!result.ok) throw new EditorError(result.error.message, result.status);
  return result.value;
}
function sessionScope(status, sessionId) {
  return status.sourceId && status.sessionWorkspaceId === status.sourceId ? { sessionId, workspaceId: status.sourceId } : void 0;
}
function publicationAction(status, version) {
  if (status.active.some((entry) => entry.key.name === version.key.name)) return { action: "deactivate", name: version.key.name };
  if (version.digest) return { action: "activate", key: version.key, digest: version.digest };
}
function pipelinePath(key) {
  if (!validToolName(key.name) || !Number.isSafeInteger(key.version) || key.version <= 0) throw new Error("Invalid pipeline path");
  return `builder/pipelines/${key.name}/v${key.version}/pipeline.json`;
}
function fileAddress(sessionId, root, path) {
  if (!root.startsWith("/") || path.split("/").some((part) => !part || part === "." || part === "..")) throw new Error("Invalid workspace file path");
  const encode = (part) => encodeURIComponent(part).replace(/%3A/gi, ":");
  return `dsh-resource://file/session/${encode(sessionId)}/${`${root.replace(/\/$/, "")}/${path}`.split("/").map(encode).join("/")}`;
}
function openWorkspaceFile(actions, sessionId, root, path) {
  actions.openResource(fileAddress(sessionId, root, path), { replaceTab: false });
}

// src/shared/limits.ts
var DEFAULT_LIMITS = Object.freeze({
  stepIoKiB: 4096,
  resultKiB: 256,
  memoryKiB: 524288,
  maxOperations: 4096,
  maxLoopIterations: 100,
  stepTimeoutSeconds: 120,
  runTimeoutSeconds: 900,
  outputDirectory: null
});
var LIMIT_MAX = {
  stepIoKiB: 65536,
  resultKiB: 65536,
  memoryKiB: 524288,
  maxOperations: 4096,
  maxLoopIterations: 4096,
  stepTimeoutSeconds: 2147483,
  runTimeoutSeconds: 2147483
};
function resolveLimits(input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Invalid limits");
  for (const key of Object.keys(input)) if (!Object.hasOwn(DEFAULT_LIMITS, key)) throw new Error(`Unknown limit: ${key}`);
  const limits = { ...DEFAULT_LIMITS, ...input };
  for (const [key, max] of Object.entries(LIMIT_MAX)) {
    const value = limits[key];
    if (!Number.isSafeInteger(value) || value < 1 || value > max) throw new Error(`Invalid limit: ${key}`);
  }
  const path = limits.outputDirectory;
  if (path !== null && (typeof path !== "string" || !path.startsWith("/") || path.includes("\0") || /\{\{|\}\}/u.test(path))) throw new Error("Output directory must be a static absolute path");
  return limits;
}

// src/shared/tool-args.ts
function parseToolArgs(text, maxBytes = MAX_INPUT_BYTES, maxItems = 4e4, maxDepth = 4 * MAX_DEPTH) {
  if (typeof text !== "string" || text.length > maxBytes || new TextEncoder().encode(text).length > maxBytes) throw new Error("Invalid argument JSON size");
  const parsed = JSON.parse(text);
  if (!isRecord(parsed)) throw new Error("Expected a JSON object");
  const tokens = /"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null|[{}\[\]:,]/gu;
  let items = 0;
  const scan = text.matchAll(tokens);
  let token = scan.next().value?.[0];
  const take = () => {
    const current = token;
    token = scan.next().value?.[0];
    return current;
  };
  function check(depth) {
    if (depth > maxDepth || ++items > maxItems) throw new Error("Argument JSON exceeds bounds");
    const value = take();
    if (value === "{") {
      const keys = /* @__PURE__ */ new Set();
      if (token !== "}") do {
        const key = JSON.parse(take());
        if (keys.has(key)) throw new Error(`Duplicate JSON key: ${key}`);
        keys.add(key);
        take();
        check(depth + 1);
      } while (token === "," && take());
      take();
    } else if (value === "[") {
      if (token !== "]") do {
        check(depth + 1);
      } while (token === "," && take());
      take();
    } else if (/^[-\d]/u.test(value)) {
      const number = Number(value);
      if (!Number.isFinite(number) || Object.is(number, -0) || Number.isInteger(number) && !Number.isSafeInteger(number) || number === 0 && /[1-9]/u.test(value.split(/[eE]/u, 1)[0])) throw new Error("Argument JSON number is out of range");
    }
  }
  check(0);
  return parsed;
}
function toolArgsError(text) {
  try {
    parseToolArgs(text);
    return false;
  } catch {
    return true;
  }
}

// src/client/PipelineEditor.tsx
var import_react5 = require("react");

// src/client/Choice.tsx
var import_react = require("react");

// src/client/Glyph.tsx
var import_jsx_runtime = require("react/jsx-runtime");
var paths = {
  templateSaved: ["M3 8L6.5 11.5L13 5"],
  saveTemplate: ["M2 2H11.5L14 4.5V14H2Z M5 2V6H11V2 M5 14V9H11V14"],
  close: ["M3.5 3.5L12.5 12.5M12.5 3.5L3.5 12.5"],
  folderUp: ["M8 13V3M4 7L8 3L12 7"],
  folder: ["M1.5 12.5V3.5Q1.5 2.5 2.5 2.5H5.5L7.5 4H13.5Q14.5 4 14.5 5V12.5Q14.5 13.5 13.5 13.5H2.5Q1.5 13.5 1.5 12.5Z", "M3.5 7H12.5"],
  folderOpen: ["M1.5 12.5V3.5Q1.5 2.5 2.5 2.5H5.5L7.5 4H12Q13 4 13 5V6.5", "M1.5 12.5L3.5 7H14.5L13 12.5Q12.75 13.5 11.75 13.5H2.5Q1.5 13.5 1.5 12.5Z"],
  play: ["M5 3L13 8L5 13Z"],
  stop: ["M4 4H12V12H4Z"],
  eye: ["M1.5 8C3.36 4.41 5.52 2.63 8 2.63C10.48 2.63 12.64 4.41 14.5 8C12.64 11.59 10.48 13.37 8 13.37C5.52 13.37 3.36 11.59 1.5 8Z"],
  "refresh": [
    "M14.5001 8C14.5 9.28552 14.1188 10.5422 13.4045 11.611C12.6903 12.6799 11.6752 13.5129 10.4875 14.0049C9.29982 14.4968 7.99295 14.6255 6.73212 14.3747C5.4713 14.124 4.31314 13.505 3.4041 12.596C2.49514 11.687 1.87614 10.5288 1.62537 9.26798C1.37459 8.00716 1.50331 6.70028 1.99525 5.51261C2.48719 4.32494 3.32025 3.30981 4.3891 2.59557C5.45795 1.88134 6.71458 1.50008 8.0001 1.5C9.9001 1.5 11.7001 2.3 13.0001 3.6L14.5001 5.1",
    "M14.4999 1.5V5.1H10.8999"
  ],
  "down": [
    "M4 6L7.29289 9.29289C7.68342 9.68342 8.31658 9.68342 8.70711 9.29289L12 6"
  ],
  "up": [
    "M12 10L8.70711 6.70711C8.31658 6.31658 7.68342 6.31658 7.29289 6.70711L4 10"
  ],
  "remove": [
    "M1.28149 3.88831H14.7187",
    "M5.41602 3.88833V2.47962C5.41602 2.29282 5.52492 2.11366 5.71876 1.98157C5.9126 1.84948 6.17551 1.77527 6.44964 1.77527H9.55053C9.82466 1.77527 10.0876 1.84948 10.2814 1.98157C10.4753 2.11366 10.5842 2.29282 10.5842 2.47962V3.88833",
    "M2.57349 3.88831L3.19366 13.2943C3.21937 13.5502 3.33952 13.7872 3.53065 13.9593C3.72178 14.1313 3.97016 14.2259 4.22729 14.2246H11.7728C12.0299 14.2259 12.2783 14.1313 12.4694 13.9593C12.6605 13.7872 12.7807 13.5502 12.8064 13.2943L13.4266 3.88831",
    "M6.44946 6.98926V11.1238",
    "M9.55054 6.98926V11.1238"
  ]
};
function Glyph({ name: name2, size = 14 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { viewBox: "0 0 16 16", width: size, height: size, fill: "none", stroke: "currentColor", strokeWidth: 1, "aria-hidden": "true", children: [
    paths[name2].map((d) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d }, d)),
    name2 === "eye" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "8", cy: "8", r: "2.25" })
  ] });
}

// src/client/Choice.tsx
var import_jsx_runtime2 = require("react/jsx-runtime");
var MenuVisibility = (0, import_react.createContext)(true);
function Choice({ value, placeholder, onOpen, options, onSelect, actions, submenu, disabled, label, "aria-labelledby": labelledBy }) {
  const visible = (0, import_react.useContext)(MenuVisibility);
  const id = (0, import_react.useId)();
  const trigger = (0, import_react.useRef)(null);
  const popup = (0, import_react.useRef)(null);
  const [expanded, setExpanded] = (0, import_react.useState)(false);
  const [inside, setInside] = (0, import_react.useState)(false);
  const submenuTrigger = (0, import_react.useRef)(null);
  const backTrigger = (0, import_react.useRef)(null);
  const returnToSubmenu = (0, import_react.useRef)(false);
  (0, import_react.useEffect)(() => {
    if (inside) backTrigger.current?.focus();
    else if (returnToSubmenu.current) {
      returnToSubmenu.current = false;
      submenuTrigger.current?.focus();
    }
    place();
  }, [inside]);
  function back() {
    returnToSubmenu.current = true;
    setInside(false);
  }
  const selected = options.find((option) => option.value === value);
  const items = () => Array.from(popup.current?.querySelectorAll("button:not(:disabled)") ?? []);
  function place() {
    const button = trigger.current;
    const menu = popup.current;
    if (!button || !menu?.matches(":popover-open")) return;
    const bounds = button.getBoundingClientRect();
    const { clientWidth: width, clientHeight: height } = document.documentElement;
    menu.style.maxWidth = `${Math.max(0, Math.min(280, width - 16))}px`;
    const below = height - bounds.bottom - 12;
    const above = bounds.top - 12;
    const useAbove = below < Math.min(menu.scrollHeight || menu.getBoundingClientRect().height, 240) && above > below;
    menu.style.maxHeight = `${Math.max(0, Math.min(280, useAbove ? above : below))}px`;
    const box = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(8, Math.min(bounds.right - box.width, width - box.width - 8))}px`;
    menu.style.top = `${useAbove ? Math.max(8, bounds.top - box.height - 4) : bounds.bottom + 4}px`;
  }
  function close(restore = false) {
    if (!popup.current?.matches(":popover-open")) return;
    popup.current.hidePopover();
    setExpanded(false);
    returnToSubmenu.current = false;
    setInside(false);
    if (restore) trigger.current?.focus();
  }
  function open(at = "selected") {
    const menu = popup.current;
    if (!visible || disabled || trigger.current?.matches(":disabled") || !menu || menu.matches(":popover-open")) return;
    onOpen?.();
    menu.showPopover();
    place();
    setExpanded(true);
    const available = items();
    (at === "last" ? available.at(-1) : at === "first" ? available[0] : menu.querySelector('[aria-checked="true"]:not(:disabled)') ?? available[0])?.focus();
  }
  function activate(run) {
    const button = trigger.current;
    if (!button || !visible || disabled || button.matches(":disabled") || !popup.current?.matches(":popover-open")) return;
    close(true);
    run(button);
  }
  (0, import_react.useEffect)(() => {
    if (!visible || disabled || trigger.current?.matches(":disabled")) close();
  });
  (0, import_react.useEffect)(() => {
    if (!expanded) return;
    function outside(event) {
      const target = event.target;
      if (target && !trigger.current?.contains(target) && !popup.current?.contains(target)) close();
    }
    function relocate(event) {
      if (event.target !== popup.current) place();
    }
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside);
    window.addEventListener("scroll", relocate, true);
    window.addEventListener("resize", place);
    const observer = typeof ResizeObserver === "undefined" ? void 0 : new ResizeObserver(place);
    if (popup.current) observer?.observe(popup.current);
    return () => {
      observer?.disconnect();
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside);
      window.removeEventListener("scroll", relocate, true);
      window.removeEventListener("resize", place);
    };
  }, [expanded]);
  function triggerKey(event) {
    if (!["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) return;
    event.preventDefault();
    if (event.repeat) return;
    if (popup.current?.matches(":popover-open")) {
      const available = items();
      (event.key === "ArrowUp" ? available.at(-1) : available[0])?.focus();
    } else open(event.key === "ArrowUp" ? "last" : "selected");
  }
  function menuKey(event) {
    if (event.repeat && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (inside) back();
      else close(true);
      return;
    }
    if (inside && event.key === "ArrowLeft") {
      event.preventDefault();
      back();
      return;
    }
    if (!inside && event.key === "ArrowRight" && event.target === submenuTrigger.current && submenu) {
      event.preventDefault();
      submenu.open();
      setInside(true);
      return;
    }
    if (event.key === "Tab") {
      close(true);
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const available = items();
    if (!available.length) return;
    const at = available.indexOf(event.target);
    const next = event.key === "Home" ? 0 : event.key === "End" ? available.length - 1 : event.key === "ArrowDown" ? (at + 1) % available.length : at < 0 ? available.length - 1 : (at + available.length - 1) % available.length;
    available[next]?.focus();
  }
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "dtb-choice-wrap", children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
      "button",
      {
        ref: trigger,
        className: "dtb-choice",
        type: "button",
        disabled: !visible || disabled || !onOpen && !options.some((option) => !option.disabled) && !actions?.some((action) => !action.disabled),
        "aria-label": label && selected ? `${label}: ${selected.label}` : label,
        "aria-labelledby": labelledBy ? `${labelledBy} ${id}-value` : void 0,
        "aria-haspopup": "menu",
        "aria-expanded": expanded,
        "aria-controls": `${id}-menu`,
        onClick: () => popup.current?.matches(":popover-open") ? close() : open(),
        onKeyDown: triggerKey,
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { id: `${id}-value`, children: selected?.label ?? placeholder ?? "\u2014" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Glyph, { name: "down" })
        ]
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { ref: popup, id: `${id}-menu`, className: "dtb-choice-menu", ...{ popover: "manual" }, role: "menu", "aria-label": label, "aria-labelledby": labelledBy, onKeyDown: menuKey, children: inside && submenu ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { ref: backTrigger, type: "button", role: "menuitem", tabIndex: -1, onClick: back, children: submenu.back }),
      submenu.render(activate)
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
      options.map((option) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
        "button",
        {
          type: "button",
          role: "menuitemradio",
          "aria-checked": option.value === value,
          disabled: disabled || option.disabled,
          tabIndex: -1,
          onClick: () => {
            if (!option.disabled) activate((from) => {
              if (option.value !== value) onSelect(option.value, from);
            });
          },
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { children: [
              option.label,
              option.detail && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("small", { children: option.detail })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dtb-choice-mark", "aria-hidden": "true", children: option.value === value ? "\u2713" : "" })
          ]
        },
        option.value
      )),
      options.length > 0 && !!actions?.length && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { role: "separator", className: "dtb-choice-separator" }),
      actions?.map((action) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
        "button",
        {
          type: "button",
          role: "menuitem",
          tabIndex: -1,
          disabled: disabled || action.disabled,
          onClick: () => {
            if (!action.disabled) activate(action.onSelect);
          },
          children: action.label
        },
        action.label
      )),
      submenu && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("button", { ref: submenuTrigger, type: "button", role: "menuitem", tabIndex: -1, "aria-haspopup": "menu", onClick: () => {
        submenu.open();
        setInside(true);
      }, children: [
        submenu.label,
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { "aria-hidden": "true", children: "\u203A" })
      ] })
    ] }) })
  ] });
}
function ActionMenu({ label, actions, disabled, submenu }) {
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Choice, { label, placeholder: label, value: "", options: [], actions, submenu, disabled, onSelect: () => {
  } });
}

// src/client/ParameterEditor.tsx
var import_react2 = require("react");
var import_jsx_runtime3 = require("react/jsx-runtime");
var types = VALUE_TYPES.filter((t) => t !== "null");
var hasChildren = (shape) => shape.type === "array" ? !!shape.items : shape.type === "object" && !!shape.properties?.length;
function ParameterList({ t, entries, change, confirmDelete, depth = 0, renderValue }) {
  const [keys, setKeys] = (0, import_react2.useState)(entries.map((_, i) => `saved-${i}`));
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dtb-stack", children: [
    entries.map((value, i) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
      ShapeCard,
      {
        t,
        value,
        named: value,
        depth,
        confirmDelete,
        nameTaken: (name2) => entries.some((p, j) => i !== j && p.name === name2),
        change: (shape, named) => {
          const fields = named ?? value;
          const next = { ...shape, name: fields.name, description: fields.description, required: fields.required };
          change(entries.map((p, j) => i === j ? next : p), value.name === next.name ? void 0 : { from: value.name, to: next.name });
        },
        remove: () => {
          setKeys(keys.filter((_, j) => i !== j));
          change(entries.filter((_, j) => i !== j));
        },
        children: renderValue?.(value, keys[i] ?? i)
      },
      keys[i] ?? i
    )),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "dtb-trailing-actions", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", disabled: entries.length >= 128, onClick: () => {
      setKeys([...keys, newId()]);
      change([...entries, { name: "", type: "string" }]);
    }, children: t("addParameter") }) })
  ] });
}
function ShapeCard({ t, value, named, change, remove, confirmDelete, depth, nameTaken, children }) {
  const id = (0, import_react2.useId)();
  const [expanded, setExpanded] = (0, import_react2.useState)(false);
  const [duplicate, setDuplicate] = (0, import_react2.useState)();
  const label = named ? named.name || t("name") : t("arrayItem");
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dtb-node", children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dtb-node-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("button", { className: "dtb-disclosure", type: "button", "aria-expanded": expanded, "aria-controls": id, onClick: () => setExpanded(!expanded), children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Glyph, { name: "down" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { children: [
          label,
          " ",
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("small", { children: [
            "\xB7 ",
            t(value.type)
          ] })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dtb-node-actions dtb-parameter-actions", children: [
        named && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t("required") }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Toggle, { label: `${t("required")} \xB7 ${label}`, checked: !!named.required, onChange: () => change(value, { ...named, required: !named.required }) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "dtb-icon-button dtb-danger-icon", "aria-label": `${t("remove")} \xB7 ${label}`, onClick: (e) => confirmDelete(label, e.currentTarget, remove, hasChildren(value)), children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Glyph, { name: "remove" }) })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { id, className: "dtb-stack dtb-node-body", hidden: !expanded, children: [
      named && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Text, { label: t("name"), value: duplicate ?? named.name, error: duplicate !== void 0 ? t("duplicateArgument") : void 0, edit: (name2) => {
          if (nameTaken?.(name2)) {
            setDuplicate(name2);
            return;
          }
          setDuplicate(void 0);
          change(value, { ...named, name: name2 });
        } }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Text, { label: t("description"), value: named.description ?? "", edit: (description) => change(value, { ...named, description }), multi: true })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "dtb-settings", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(ChoiceField, { caption: t("type"), row: true, value: value.type, options: types.map((value2) => ({ value: value2, label: t(value2) })), onSelect: (type, button) => {
        if (type === value.type) return;
        const apply2 = () => change({ type });
        if (hasChildren(value)) confirmDelete(label, button, apply2, true);
        else apply2();
      } }) }),
      depth < MAX_DEPTH && value.type === "array" && (value.items ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
        ShapeCard,
        {
          t,
          value: value.items,
          change: (items) => change({ type: "array", items }),
          remove: () => change({ type: "array" }),
          confirmDelete,
          depth: depth + 1
        }
      ) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", onClick: () => change({ type: "array", items: { type: "string" } }), children: t("arrayItem") })),
      depth < MAX_DEPTH && value.type === "object" && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dtb-stack", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t("objectFields") }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
          ParameterList,
          {
            t,
            entries: value.properties ?? [],
            change: (properties) => change({ type: "object", properties }),
            confirmDelete,
            depth: depth + 1
          }
        )
      ] }),
      children
    ] })
  ] });
}

// src/client/ToolArguments.tsx
var import_react3 = require("react");

// src/client/tool-argument-fields.ts
function matches(value, type) {
  switch (type) {
    case "array":
      return Array.isArray(value);
    case "object":
      return isRecord(value);
    case "integer":
      return typeof value === "number" && Number.isSafeInteger(value);
    default:
      return typeof value === type;
  }
}
function readToolArgumentFields(argsJson, form) {
  try {
    const args = parseToolArgs(argsJson);
    const fields = new Map(form.fields.map((field) => [field.name, field.type]));
    return Object.entries(args).every(([name2, value]) => {
      const type = fields.get(name2);
      return type !== void 0 && matches(value, type);
    }) ? args : void 0;
  } catch {
    return void 0;
  }
}
function editToolArgumentField(argsJson, field, raw) {
  try {
    const args = parseToolArgs(argsJson);
    if (raw === void 0) delete args[field.name];
    else {
      const values = field.type === "string" ? [raw] : parseToolArgs(`{"values":[${raw}]}`).values;
      if (!Array.isArray(values) || values.length !== 1 || !matches(values[0], field.type)) return { ok: false, raw };
      Object.defineProperty(args, field.name, { value: values[0], enumerable: true, configurable: true, writable: true });
    }
    const result = JSON.stringify(args, null, 2);
    parseToolArgs(result);
    return { ok: true, argsJson: result };
  } catch {
    return { ok: false, raw: raw ?? "" };
  }
}

// src/client/ToolArguments.tsx
var import_jsx_runtime4 = require("react/jsx-runtime");
function ToolArguments({ t, target, argsJson, invalid, visible, scope, disabled, readForm, update }) {
  const [loaded, setLoaded] = (0, import_react3.useState)();
  const reader = (0, import_react3.useRef)(readForm);
  reader.current = readForm;
  const typed = (0, import_react3.useRef)(/* @__PURE__ */ new Map());
  const [manual, setManual] = (0, import_react3.useState)(false);
  (0, import_react3.useEffect)(() => {
    if (!target || !visible || !reader.current) return;
    const ctrl = new AbortController();
    void reader.current(target, ctrl.signal).then((form2) => {
      if (!ctrl.signal.aborted) setLoaded({ target, scope, form: form2 });
    }, () => {
      if (!ctrl.signal.aborted) setLoaded({ target, scope, form: null });
    });
    return () => ctrl.abort();
  }, [target, visible, scope]);
  const form = loaded?.target === target && loaded.scope === scope ? loaded.form : void 0;
  const args = (0, import_react3.useMemo)(() => form && readToolArgumentFields(argsJson, form), [form, argsJson]);
  const hasInvalid = Object.keys(invalid ?? {}).length > 0;
  const showFields = !!(form?.fields.length && args && (!manual || hasInvalid));
  function edit(field, raw) {
    const result = editToolArgumentField(argsJson, field, raw);
    const next = Object.fromEntries(Object.entries(invalid ?? {}).filter(([name2]) => name2 !== field.name));
    if (!result.ok) Object.defineProperty(next, field.name, { value: result.raw, enumerable: true });
    if (result.ok && raw !== void 0) {
      const value = readToolArgumentFields(result.argsJson, form)?.[field.name];
      if (value !== void 0) typed.current.set(field.name, { raw, value: JSON.stringify(value) });
    } else typed.current.delete(field.name);
    update(result.ok ? result.argsJson : argsJson, next);
  }
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "dtb-stack", children: [
    !!form?.fields.length && /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "dtb-row", children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("button", { type: "button", "aria-pressed": showFields, disabled: !args || disabled, onClick: () => setManual(false), children: t("argumentFields") }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("button", { type: "button", "aria-pressed": !showFields, disabled: hasInvalid || disabled, onClick: () => {
        typed.current.clear();
        setManual(true);
      }, children: t("argsJson") })
    ] }),
    showFields && form && args ? form.fields.map((field) => {
      const bad = invalid && Object.hasOwn(invalid, field.name);
      const present = Object.hasOwn(args, field.name);
      const remembered = typed.current.get(field.name);
      const raw = bad ? invalid[field.name] : !present ? "" : remembered?.value === JSON.stringify(args[field.name]) && remembered ? remembered.raw : field.type === "string" ? args[field.name] : JSON.stringify(args[field.name], null, 2);
      const label = `${field.name}${field.required ? ` \xB7 ${t("required")}` : ""}`;
      const container = field.type === "array" || field.type === "object";
      const error = bad ? t("invalidInput") : void 0;
      return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "dtb-stack", children: [
        field.type === "boolean" ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(ChoiceField, { caption: label, value: raw, options: [
          { value: "", label: "\u2014" },
          { value: "true", label: "true" },
          { value: "false", label: "false" }
        ], onSelect: (value) => edit(field, value || void 0) }) : field.type === "integer" || field.type === "number" ? /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(Field, { label, children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("input", { type: "number", step: field.type === "integer" ? 1 : "any", value: raw, "aria-invalid": !!bad || void 0, onChange: (event) => edit(field, event.currentTarget.value) }),
          error && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("small", { className: "dtb-error", children: error })
        ] }) : /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(Text, { label, value: raw, edit: (value) => edit(field, value), multi: true, code: container, error }),
        field.description && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("small", { className: "dtb-notice", children: field.description }),
        (present || bad) && field.type !== "boolean" && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("button", { type: "button", onClick: () => edit(field, void 0), "aria-label": `${t("argumentUnset")}: ${field.name}`, children: t("argumentUnset") })
      ] }, field.name);
    }) : /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(import_jsx_runtime4.Fragment, { children: [
      form && (!form.fields.length || !args) && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("small", { className: "dtb-notice", children: t(form.fields.length ? "argumentsRequireJson" : "noToolArguments") }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("fieldset", { disabled: hasInvalid || disabled, children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(Text, { label: t("argsJson"), value: argsJson, edit: (value) => update(value, {}), multi: true, code: true, error: toolArgsError(argsJson) ? t("invalidArgsJson") : void 0 }) })
    ] }),
    hasInvalid && /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "dtb-stack", children: [
      !showFields && Object.entries(invalid).map(([key, value]) => /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("pre", { children: [
        key,
        ": ",
        value
      ] }, key)),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("small", { role: "alert", className: "dtb-error", children: t("invalidArgumentFields") }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("button", { type: "button", disabled, onClick: () => update(argsJson, {}), children: t("discardArgumentEdits") })
    ] })
  ] });
}

// src/client/OutputFolderDialog.tsx
var import_react4 = require("react");
var import_jsx_runtime5 = require("react/jsx-runtime");
var folderName = (path) => path.replace(/\/+$/, "").split("/").at(-1) || "/";
function OutputFolderDialog({ initialPath, defaultPath, readListing, onChoose, onCancel, returnFocus, t }) {
  const id = (0, import_react4.useId)();
  const dialog = (0, import_react4.useRef)(null);
  const cancel = (0, import_react4.useRef)(null);
  const request = (0, import_react4.useRef)(null);
  const list = (0, import_react4.useRef)(null);
  function finish(action) {
    request.current?.abort();
    dialog.current?.close();
    action();
    returnFocus.current?.focus();
  }
  const [listing, setListing] = (0, import_react4.useState)();
  const [selected, setSelected] = (0, import_react4.useState)(initialPath ?? defaultPath);
  const [pending, setPending] = (0, import_react4.useState)(false);
  const [failed, setFailed] = (0, import_react4.useState)(false);
  function browse(path, keepSelection = false) {
    if (list.current?.contains(document.activeElement)) list.current.focus();
    request.current?.abort();
    const ctrl = new AbortController();
    request.current = ctrl;
    setPending(true);
    setFailed(false);
    void readListing(path, ctrl.signal).then((result) => {
      if (ctrl.signal.aborted || request.current !== ctrl) return;
      setListing(result);
      if (!keepSelection) setSelected(result.path);
      setPending(false);
    }, () => {
      if (!ctrl.signal.aborted && request.current === ctrl) {
        setFailed(true);
        setPending(false);
      }
    });
  }
  (0, import_react4.useEffect)(() => {
    dialog.current?.showModal();
    cancel.current?.focus();
    browse(initialPath && initialPath !== defaultPath ? initialPath : void 0, true);
    return () => {
      request.current?.abort();
    };
  }, []);
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("dialog", { ref: dialog, className: "dtb-dialog dtb-folder-dialog", "aria-labelledby": id, onCancel: (e) => {
    e.preventDefault();
    finish(onCancel);
  }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "dtb-dialog-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("h2", { id, children: t("chooseFolder") }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { className: "dtb-icon-button", type: "button", "aria-label": t("close"), onClick: () => finish(onCancel), children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(Glyph, { name: "close" }) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "dtb-stack", children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "dtb-folder-path", title: selected, children: selected }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", onClick: () => {
        request.current?.abort();
        setPending(false);
        setFailed(false);
        setSelected(defaultPath);
      }, title: defaultPath, children: t("defaultFolder") }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { ref: list, tabIndex: -1, className: "dtb-folder-list", role: "group", "aria-label": t("chooseFolder"), "aria-busy": pending, children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("button", { type: "button", disabled: pending || !listing?.parent, "aria-label": listing?.parent ? `${t("folderUp")}: ${folderName(listing.parent)}` : t("folderUp"), onClick: () => browse(listing?.parent), children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(Glyph, { name: "folderUp" }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: listing?.parent ? folderName(listing.parent) : "\u2014" })
        ] }),
        listing && /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("button", { type: "button", disabled: pending, title: listing.path, "aria-current": selected === listing.path ? "location" : void 0, onClick: () => setSelected(listing.path), children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(Glyph, { name: "folderOpen" }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: folderName(listing.path) })
        ] }),
        listing?.entries.map((entry) => /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("button", { type: "button", className: "dtb-folder-child", title: entry.path, disabled: pending, onClick: () => browse(entry.path), children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(Glyph, { name: "folder" }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: entry.name })
        ] }, entry.path))
      ] }),
      pending && /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("small", { role: "status", children: t("busy") }),
      failed && /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(import_jsx_runtime5.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("small", { role: "alert", children: t("folderError") }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", onClick: () => browse(void 0, true), children: t("browseSource") })
      ] }),
      listing?.truncated && /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("small", { children: t("folderTruncated") })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("footer", { className: "dtb-row", children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { ref: cancel, type: "button", onClick: () => finish(onCancel), children: t("cancel") }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", className: "dtb-primary", disabled: pending || selected !== defaultPath && (failed || selected !== listing?.path), onClick: () => finish(() => onChoose(selected)), children: t("choose") })
    ] })
  ] });
}

// src/client/PipelineEditor.tsx
var import_jsx_runtime6 = require("react/jsx-runtime");
var types2 = ["script", "model", "chat", "loop", "if", "tool", "text"];
var newId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => n.toString(16).padStart(2, "0")).join("");
function makeNode(type) {
  const id = newId();
  const output = `value_${id}`;
  switch (type) {
    case "text":
      return { id, type, options: { template: "", output } };
    case "script":
      return { id, type, options: { source: "printf %s hello", output } };
    case "model":
      return { id, type, options: { user: "", output } };
    case "chat":
      return { id, type, options: { message: "", output } };
    case "loop":
      return { id, type, options: { input: "[]", item: "item", steps: [], resultTemplate: "{{ item }}", output } };
    case "if":
      return { id, type, options: { input: "", operator: "not-empty", then: [], otherwise: [] } };
    case "tool":
      return { id, type, options: { target: "", argsJson: "{}", output } };
  }
}
function Field({ label, children, row = false }) {
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("label", { className: row ? "dtb-setting" : "dtb-field", children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { children: label }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "dtb-control", children })
  ] });
}
function Group({ title, children, className = "", disabled }) {
  const id = (0, import_react5.useId)();
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("section", { className: `dtb-group ${className}`, "aria-labelledby": id, children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("h3", { id, children: title }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("fieldset", { "aria-labelledby": id, disabled, children })
  ] });
}
function ChoiceField({ caption, row, ...props }) {
  const id = (0, import_react5.useId)();
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: row ? "dtb-setting" : "dtb-field", children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { id, children: caption }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "dtb-control", children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Choice, { ...props, "aria-labelledby": id }) })
  ] });
}
function Text({ label, value, edit, multi = false, code = false, error }) {
  const id = (0, import_react5.useId)();
  const errorAttrs = { "aria-invalid": error ? true : void 0, "aria-describedby": error ? `${id}-detail` : void 0 };
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(Field, { label, children: [
    multi ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("textarea", { ...errorAttrs, className: code ? "dtb-code" : void 0, spellCheck: code ? false : void 0, value, onChange: (e) => edit(e.target.value) }) : /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("input", { ...errorAttrs, value, onChange: (e) => edit(e.target.value) }),
    " ",
    error && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("small", { id: `${id}-detail`, className: "dtb-error", children: error })
  ] });
}
function Numeric({ label, value, edit, min, max, integer, hint }) {
  const id = (0, import_react5.useId)();
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(Field, { label, row: true, children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("input", { type: "number", min, max, "aria-describedby": hint ? id : void 0, step: integer ? 1 : "any", value: value ?? "", onChange: (e) => edit(e.target.value === "" ? void 0 : e.target.valueAsNumber) }),
    hint && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("small", { id, children: hint })
  ] });
}
function ModelFields({ t, models, selection, edit }) {
  const current = selection ? JSON.stringify([selection.provider, selection.model]) : "";
  const options = (models ?? []).flatMap((group) => group.models.map((model) => ({ value: JSON.stringify([group.id, model.id]), label: `${group.name} \xB7 ${model.name}` })));
  const efforts = models?.find((group) => group.id === selection?.provider)?.models.find((model) => model.id === selection?.model)?.reasoning?.efforts ?? [];
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(import_jsx_runtime6.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      ChoiceField,
      {
        caption: t("modelId"),
        row: true,
        value: current,
        options: [
          { value: "", label: t("modelDefault") },
          ...options,
          ...selection && !options.some((o) => o.value === current) ? [{ value: current, label: `${selection.model} \xB7 ${t("catalogUnavailable")}`, disabled: true }] : []
        ],
        onSelect: (value) => {
          if (!value) edit();
          else {
            const [provider, model] = JSON.parse(value);
            edit({ provider, model });
          }
        }
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ChoiceField, { caption: t("reasoningEffort"), row: true, disabled: !selection, value: selection?.reasoningEffort ?? "", options: [
      { value: "", label: t("modelDefault") },
      ...efforts.map((e) => ({ value: e.id, label: e.name }))
    ], onSelect: (value) => {
      if (selection) edit({ ...selection, reasoningEffort: value || void 0 });
    } })
  ] });
}
function ChatDestinationFields({ t, workspaces = [], workspaceId, target, edit, refresh, inherit = false }) {
  const sessions = workspaces.find((space) => space.id === workspaceId)?.sessions ?? [];
  const labels = sessions.map((session) => session.title || t("chatUntitledSession"));
  const counts = /* @__PURE__ */ new Map();
  for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1);
  const sessionOptions = sessions.map((session, index) => {
    const label = labels[index];
    let length = 8;
    if (counts.get(label) > 1) {
      while (length < session.id.length && sessions.some((other, i) => i !== index && labels[i] === label && other.id.slice(-length) === session.id.slice(-length))) length++;
    }
    return { value: `existing:${session.id}`, label: counts.get(label) > 1 ? `${label} \xB7 ${session.id.slice(-length)}` : label };
  });
  const savedSession = target?.kind === "existing" ? target.sessionId : void 0;
  const destination = savedSession ? `existing:${savedSession}` : target?.kind === "new" ? "new" : "";
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(import_jsx_runtime6.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ChoiceField, { caption: t("chatWorkspace"), row: true, value: workspaceId ?? (target ? "__incomplete__" : ""), onOpen: refresh, options: [{ value: "", label: t(inherit ? "chatInherit" : "chatNone") }, ...target && !workspaceId ? [{ value: "__incomplete__", label: t("chooseChatSession"), disabled: true }] : [], ...workspaces.map((space) => ({ value: space.id, label: space.title })), ...workspaceId && !workspaces.some((space) => space.id === workspaceId) ? [{ value: workspaceId, label: workspaceId, disabled: true }] : []], onSelect: (value) => {
      if (!value) edit();
      else if (value !== workspaceId) edit(value);
    } }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ChoiceField, { caption: t("chatSession"), row: true, value: destination, disabled: !workspaceId, onOpen: refresh, options: [{ value: "new", label: t("chatNewSession") }, ...sessionOptions, ...savedSession && !sessions.some((session) => session.id === savedSession) ? [{ value: destination, label: t("chatUnavailableSession"), disabled: true }] : []], onSelect: (value) => edit(workspaceId, value === "new" ? { kind: "new" } : { kind: "existing", sessionId: value.slice(9) }) }),
    Boolean(workspaceId) !== Boolean(target) && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("small", { className: "dtb-error", children: t("chooseChatSession") })
  ] });
}
function cloneTemplate(node, nextId) {
  const copy = structuredClone(node);
  function rekey(step) {
    step.id = nextId();
    if (step.type === "loop") step.options.steps.forEach(rekey);
    if (step.type === "if") {
      step.options.then.forEach(rekey);
      step.options.otherwise?.forEach(rekey);
    }
  }
  rekey(copy);
  return copy;
}
function NodeFields({ t, node, change, models, confirmDelete, path, trial }) {
  const { type, options } = node;
  const update = (patch) => change({ ...node, options: { ...options, ...patch } });
  const text = (label, key, value, multi = false) => /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Text, { label: t(label), value, edit: (v) => update({ [key]: v }), multi });
  if (type === "text") return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(import_jsx_runtime6.Fragment, { children: [
    text("text", "template", options.template, true),
    text("output", "output", options.output)
  ] });
  if (type === "script") return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(import_jsx_runtime6.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Text, { label: t("stdin"), value: options.stdin ?? "", edit: (stdin) => update({ stdin }), multi: true }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Text, { label: t("bash"), value: options.source, edit: (source) => update({ source }), multi: true, code: true }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("small", { className: "dtb-notice", children: t("bashHint") }),
    text("output", "output", options.output)
  ] });
  if (type === "model") {
    const controls = options.controls ?? {};
    const control = (key, value) => update({ controls: { ...controls, [key]: value } });
    const selection = options.provider && options.model ? { provider: options.provider, model: options.model, reasoningEffort: controls.reasoningEffort } : void 0;
    return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(import_jsx_runtime6.Fragment, { children: [
      text("system", "system", options.system ?? "", true),
      text("user", "user", options.user, true),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "dtb-settings dtb-model-settings", children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ModelFields, { t, models, selection, edit: (selected) => update({ provider: selected?.provider, model: selected?.model, controls: { ...controls, reasoningEffort: selected?.reasoningEffort } }) }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Numeric, { label: t("temperature"), value: controls.temperature, edit: (v) => control("temperature", v), min: 0, max: 2, hint: t("temperatureHint") }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Numeric, { label: t("maxTokens"), value: controls.maxTokens, integer: true, edit: (v) => control("maxTokens", v), min: 1, hint: t("maxTokensHint") })
      ] }),
      !models?.length && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("small", { className: "dtb-notice", children: t("catalogUnavailable") }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Text, { label: t("stopSequences"), value: controls.stop?.join("\n") ?? "", edit: (v) => control("stop", v ? v.split("\n") : void 0), multi: true }),
      text("output", "output", options.output)
    ] });
  }
  if (type === "chat") {
    return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(import_jsx_runtime6.Fragment, { children: [
      text("chatMessage", "message", options.message, true),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "dtb-settings", children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ModelFields, { t, models, selection: options.model, edit: (model) => update({ model }) }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ChatDestinationFields, { t, workspaces: trial.chatTargets, workspaceId: options.workspaceId, target: options.target, refresh: trial.refreshChatTargets, inherit: true, edit: (workspaceId, target) => update({ workspaceId, target }) }),
        !options.workspaceId && !options.target && !trial.defaultChatComplete && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("small", { className: "dtb-error", children: t("chatMissingDefault") })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("small", { className: "dtb-notice", children: t("chatTrialOnly") }),
      text("output", "output", options.output)
    ] });
  }
  if (type === "loop") return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(import_jsx_runtime6.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("fieldset", { className: "dtb-stack", disabled: trial.disabled, children: [
      text("input", "input", options.input),
      text("item", "item", options.item)
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Group, { title: t("loopBody"), className: "dtb-branch", children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Steps, { trial, t, models, confirmDelete, steps: options.steps, path: `${path} / ${t("loopBody")}`, change: (steps) => update({ steps }) }) }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("fieldset", { className: "dtb-stack", disabled: trial.disabled, children: [
      text("template", "resultTemplate", options.resultTemplate),
      text("output", "output", options.output)
    ] })
  ] });
  if (type === "if") return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(import_jsx_runtime6.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("fieldset", { className: "dtb-stack", disabled: trial.disabled, children: [
      text("input", "input", options.input),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ChoiceField, { caption: t("operator"), value: options.operator, options: OPERATORS.map((value) => ({ value, label: t(value) })), onSelect: (operator) => update({ operator }) }),
      operatorUsesOperand(options.operator) && text(options.operator === "regex" ? "regexOperand" : "operand", "operand", options.operand ?? "")
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Group, { title: t("then"), className: "dtb-branch", children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Steps, { trial, t, models, confirmDelete, steps: options.then, path: `${path} / ${t("then")}`, change: (then) => update({ then }) }) }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Group, { title: t("otherwise"), className: "dtb-branch", children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Steps, { trial, t, models, confirmDelete, steps: options.otherwise ?? [], path: `${path} / ${t("otherwise")}`, change: (otherwise) => update({ otherwise }) }) })
  ] });
  const targets = trial.targets ?? [];
  const invalid = Object.hasOwn(trial.invalidToolFields ?? {}, node.id) ? trial.invalidToolFields?.[node.id] : void 0;
  const blocked = Object.keys(invalid ?? {}).length > 0;
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(import_jsx_runtime6.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      ChoiceField,
      {
        caption: t("tool"),
        row: true,
        value: options.target,
        placeholder: t("chooseTool"),
        onOpen: trial.refreshTargets,
        options: [
          ...targets.map((target) => ({ value: target.name, label: target.name, disabled: !target.visible })),
          ...options.target && !targets.some((row) => row.name === options.target) ? [{ value: options.target, label: `${options.target} \xB7 ${t("catalogUnavailable")}`, disabled: true }] : []
        ],
        disabled: trial.disabled || blocked,
        onSelect: (target) => update({ target })
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      ToolArguments,
      {
        t,
        target: options.target,
        argsJson: options.argsJson,
        invalid,
        scope: trial.formScope,
        visible: trial.editorVisible !== false,
        disabled: trial.disabled,
        readForm: trial.readToolForm,
        update: (argsJson, next) => trial.changeToolArguments ? trial.changeToolArguments(node.id, argsJson, next) : update({ argsJson })
      },
      options.target
    ),
    text("output", "output", options.output)
  ] });
}
function StepCard({ t, step, index, last, models, move, remove, change, confirmDelete, path, trial }) {
  const [expanded, setExpanded] = (0, import_react5.useState)(false);
  const bodyId = (0, import_react5.useId)();
  const title = step.meta?.title?.trim() || t(step.type);
  const location = `${path ? `${path} / ` : ""}${index + 1}. ${title}`;
  const summary = step.type === "if" ? `${step.options.input.trim().slice(0, 40)} ${t(step.options.operator)}`.trim() : step.options.output;
  const status = trial.stepStatus?.(step.id) ?? "neutral";
  const templateSaved = trial.savedTemplateStepId === step.id;
  const action = (name2, onClick, disabled = false) => /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { className: "dtb-icon-hint", children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { className: `dtb-icon-button${name2 === "remove" ? " dtb-danger-icon" : name2 === "templateSaved" ? " dtb-saved-icon" : ""}`, type: "button", "aria-label": `${t(name2)} \xB7 ${location}`, disabled, onClick, children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Glyph, { name: name2 === "testStep" ? "play" : name2 }) }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "dtb-tooltip", "aria-hidden": "true", children: t(name2) })
  ] });
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "dtb-node", children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "dtb-node-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("button", { className: "dtb-disclosure", type: "button", "aria-expanded": expanded, "aria-controls": bodyId, onClick: () => setExpanded(!expanded), children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "dtb-step-dot", "data-outcome": status, role: "img", "aria-label": t(status === "success" ? "success" : status === "error" ? "error" : "stepNotRun") }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { className: "dtb-step-heading", children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { children: [
            index + 1,
            ". ",
            title
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("small", { children: [
            t(step.type),
            summary && ` \xB7 ${summary}`
          ] })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "dtb-node-actions", children: [
        action("up", () => move(index - 1), index === 0 || trial.disabled),
        action("down", () => move(index + 1), last || trial.disabled),
        trial.onTest && (trial.testing === step.id ? action("stop", () => trial.onStop?.(), trial.cancelling) : action("testStep", (e) => trial.onTest?.(step.id, e.currentTarget, location), trial.disabled || trial.testDisabled)),
        trial.templateActions && action(templateSaved ? "templateSaved" : "saveTemplate", (e) => trial.templateActions?.save(title, step, e.currentTarget), trial.disabled),
        action("remove", (e) => {
          const nonEmpty = step.type === "loop" ? step.options.steps.length : step.type === "if" ? step.options.then.length || step.options.otherwise?.length : false;
          confirmDelete(location, e.currentTarget, remove, !!nonEmpty);
        }, trial.disabled)
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { id: bodyId, className: "dtb-stack dtb-node-body", hidden: !expanded, children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("fieldset", { className: "dtb-stack", disabled: trial.disabled, children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Text, { label: t("toolName"), value: step.meta?.title ?? "", edit: (title2) => change({ ...step, meta: { ...step.meta, title: title2 } }) }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Text, { label: t("description"), value: step.meta?.description ?? "", edit: (description) => change({ ...step, meta: { ...step.meta, description } }), multi: true }),
        step.type !== "loop" && step.type !== "if" && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(NodeFields, { t, models, node: step, change, confirmDelete, path: location, trial })
      ] }),
      (step.type === "loop" || step.type === "if") && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(NodeFields, { t, models, node: step, change, confirmDelete, path: location, trial }),
      trial.renderTrial?.(step.id)
    ] })
  ] });
}
function Steps({ t, steps, change, models, confirmDelete, path = "", trial }) {
  const [templates, setTemplates] = (0, import_react5.useState)();
  const [templateError, setTemplateError] = (0, import_react5.useState)("");
  const [reading, setReading] = (0, import_react5.useState)(false);
  const request = (0, import_react5.useRef)(null);
  const latest = (0, import_react5.useRef)({ steps, change });
  latest.current = { steps, change };
  (0, import_react5.useEffect)(() => {
    setReading(false);
    return () => {
      request.current?.abort();
      request.current = null;
    };
  }, [trial.disabled, trial.editorVisible]);
  function loadTemplates() {
    request.current?.abort();
    const ctrl = new AbortController();
    request.current = ctrl;
    setTemplates(void 0);
    setTemplateError("");
    setReading(false);
    void trial.templateActions.list(ctrl.signal).then((result) => {
      if (!ctrl.signal.aborted) setTemplates(result);
    }, (error) => {
      if (!ctrl.signal.aborted) {
        setTemplates([]);
        setTemplateError(messageOf(error));
      }
    });
  }
  function insertTemplate(id) {
    request.current?.abort();
    const ctrl = new AbortController();
    request.current = ctrl;
    setTemplateError("");
    setReading(true);
    void trial.templateActions.read(id, ctrl.signal).then((node) => {
      if (request.current === ctrl && !ctrl.signal.aborted) latest.current.change([...latest.current.steps, cloneTemplate(node, newId)]);
    }).catch((error) => {
      if (!ctrl.signal.aborted) setTemplateError(messageOf(error));
    }).finally(() => {
      if (request.current === ctrl && !ctrl.signal.aborted) setReading(false);
    });
  }
  const move = (from, to) => {
    const next = [...steps];
    [next[from], next[to]] = [next[to], next[from]];
    change(next);
  };
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "dtb-stack", children: [
    steps.map((step, i) => /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      StepCard,
      {
        trial,
        t,
        step,
        index: i,
        last: i === steps.length - 1,
        models,
        confirmDelete,
        path,
        move: (to) => move(i, to),
        remove: () => change(steps.filter((_, j) => i !== j)),
        change: (node) => change(steps.map((s, j) => j === i ? node : s))
      },
      step.id
    )),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "dtb-trailing-actions", children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ActionMenu, { disabled: trial.disabled || reading && trial.editorVisible !== false, label: t("addStep"), submenu: trial.templateActions && {
      label: t("templateMenu"),
      back: t("templateBack"),
      open: loadTemplates,
      render: (activate) => templates?.length ? templates.map((template) => /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "dtb-template-row", role: "presentation", children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", role: "menuitem", tabIndex: -1, title: template.name, onClick: () => activate(() => insertTemplate(template.id)), children: template.name }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", role: "menuitem", tabIndex: -1, className: "dtb-template-trash", "aria-label": `${t("deleteTemplate")}: ${template.name}`, onClick: () => activate((trigger) => trial.templateActions?.remove(template, trigger)), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Glyph, { name: "remove" }) })
      ] }, template.id)) : /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("small", { role: "status", children: t(templates ? "noTemplates" : "busy") })
    }, actions: types2.map((type) => ({ label: t(type), onSelect: () => change([...steps, makeNode(type)]) })) }) }),
    templateError && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("small", { className: "dtb-error", role: "alert", children: templateError })
  ] });
}
function Toggle({ label, checked, onChange, disabled }) {
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { className: "dtb-switch", type: "button", role: "switch", "aria-label": label, "aria-checked": checked, disabled, onClick: onChange, children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { "aria-hidden": "true" }) });
}
function Fold({ title, children }) {
  const [open, setOpen] = (0, import_react5.useState)(false);
  const id = (0, import_react5.useId)();
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("section", { className: "dtb-group dtb-section-divider", "aria-labelledby": `${id}-heading`, children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("h3", { id: `${id}-heading`, children: /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("button", { className: "dtb-disclosure dtb-settings-disclosure", type: "button", "aria-expanded": open, "aria-controls": id, onClick: () => setOpen(!open), children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Glyph, { name: "down" }),
      title
    ] }) }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { id, className: "dtb-stack dtb-settings-body", hidden: !open, children })
  ] });
}
function PipelineEditor({ t, document: document2, edit, models, confirmDelete, version, toolName: toolName2, onNameChange, nameError, sourceRoot, readOutputFolders, environmentNames, refreshEnvironmentNames, visible = true, ...trial }) {
  const [folderOpen, setFolderOpen] = (0, import_react5.useState)(false);
  const folderTrigger = (0, import_react5.useRef)(null);
  (0, import_react5.useEffect)(() => {
    if (!visible) setFolderOpen(false);
  }, [visible]);
  const defaultPath = `${sourceRoot?.replace(/\/$/, "") ?? ""}/builder/output`;
  function closeFolder() {
    setFolderOpen(false);
  }
  function parameters(next, rename) {
    const reconcile = (entries) => Object.fromEntries(Object.entries(entries ?? {}).flatMap(([key, value]) => {
      const name2 = key === rename?.from ? rename.to : key;
      return next.some((p) => p.name === name2) ? [[name2, value]] : [];
    }));
    const testValues = reconcile(document2.testValues), invalidFixtures = reconcile(document2.invalidFixtures);
    const { testValues: _old, invalidFixtures: _invalid, ...rest } = document2;
    edit({ ...rest, parameters: next, ...Object.keys(testValues).length > 0 && { testValues }, ...Object.keys(invalidFixtures).length > 0 && { invalidFixtures } });
  }
  const numericText = (0, import_react5.useRef)(/* @__PURE__ */ new WeakMap());
  function fixture(p) {
    const numeric = p.type === "number" || p.type === "integer";
    const caption = t({ string: "testValueString", number: "testValueNumber", integer: "testValueInteger", boolean: "testValueBoolean", array: "testValueArray", object: "testValueObject" }[p.type]);
    const values = document2.testValues ?? {};
    const invalid = document2.invalidFixtures ?? {};
    const error = Object.hasOwn(invalid, p.name);
    const defined = error || Object.hasOwn(values, p.name);
    const remembered = numeric ? numericText.current.get(p) : void 0;
    const raw = error ? invalid[p.name] : !defined ? "" : remembered && remembered.value === values[p.name] ? remembered.raw : p.type === "string" && typeof values[p.name] === "string" ? values[p.name] : JSON.stringify(values[p.name]);
    const set = (raw2) => {
      const val = { ...values }, bad = { ...invalid };
      delete val[p.name];
      delete bad[p.name];
      numericText.current.delete(p);
      if (raw2 !== void 0) {
        try {
          const parsed = p.type === "string" ? raw2 : numeric ? parseToolArgs(`{"value":${raw2}}`).value : JSON.parse(raw2);
          if (numeric && (typeof parsed !== "number" || p.type === "integer" && !Number.isSafeInteger(parsed))) throw new Error("Invalid number");
          if (numeric && typeof parsed === "number") numericText.current.set(p, { raw: raw2, value: parsed });
          Object.defineProperty(val, p.name, { value: parsed, enumerable: true, configurable: true, writable: true });
        } catch {
          Object.defineProperty(bad, p.name, { value: raw2, enumerable: true, configurable: true, writable: true });
        }
      }
      const { testValues: _values, invalidFixtures: _bad, ...rest } = document2;
      edit({ ...rest, ...Object.keys(val).length && { testValues: val }, ...Object.keys(bad).length && { invalidFixtures: bad } });
    };
    return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "dtb-stack", children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "dtb-setting", children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { children: t("testValue") }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Toggle, { label: t("testValue"), checked: defined, disabled: trial.disabled, onChange: () => set(!defined ? p.type === "string" ? "" : p.type === "boolean" ? "false" : p.type === "array" ? "[]" : p.type === "object" ? "{}" : "0" : void 0) })
      ] }),
      defined && (p.type === "boolean" ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ChoiceField, { caption, value: raw, options: ["true", "false"].map((value) => ({ value, label: value })), onSelect: set }) : numeric ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Field, { label: caption, children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("input", { type: "number", step: p.type === "integer" ? 1 : "any", "aria-invalid": error || void 0, value: raw, onChange: (event) => set(event.target.value) }) }) : /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Text, { label: caption, value: raw, edit: set, multi: true })),
      error && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("small", { className: "dtb-error", children: t("invalidInput") })
    ] });
  }
  function changeToolArguments(id, argsJson, invalid) {
    const pending = { ...document2.invalidToolFields };
    if (Object.keys(invalid).length) Object.defineProperty(pending, id, { value: invalid, enumerable: true, configurable: true });
    else delete pending[id];
    const walk = (nodes) => nodes.map((node) => {
      if (node.type === "tool" && node.id === id) return { ...node, options: { ...node.options, argsJson } };
      if (node.type === "loop") return { ...node, options: { ...node.options, steps: walk(node.options.steps) } };
      if (node.type === "if") return { ...node, options: { ...node.options, then: walk(node.options.then), otherwise: node.options.otherwise && walk(node.options.otherwise) } };
      return node;
    });
    edit({ ...document2, steps: walk(document2.steps), invalidToolFields: Object.keys(pending).length ? pending : void 0 });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "dtb-stack", children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(Group, { disabled: trial.disabled, title: `${t("version")} ${version}`, children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Text, { label: t("toolName"), value: document2.versionMeta?.title ?? "", edit: (title) => edit({ ...document2, versionMeta: { ...document2.versionMeta, title } }) }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Text, { label: t("description"), value: document2.versionMeta?.description ?? "", edit: (description) => edit({ ...document2, versionMeta: { ...document2.versionMeta, description } }), multi: true })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Fold, { title: t("limitsSettings"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("fieldset", { className: "dtb-stack", disabled: trial.disabled, children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Group, { title: t("settingsChats"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "dtb-settings", children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ChatDestinationFields, { t, workspaces: trial.chatTargets, workspaceId: document2.defaultChat?.workspaceId, target: document2.defaultChat?.target, refresh: trial.refreshChatTargets, edit: (workspaceId, target) => edit({ ...document2, defaultChat: workspaceId || target ? { workspaceId, target } : void 0 }) }) }) }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Group, { title: t("settingsFallback"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "dtb-settings", children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ModelFields, { t, models, selection: document2.defaultModel, edit: (defaultModel) => edit({ ...document2, defaultModel }) }) }) }),
      [["settingsData", ["stepIoKiB", "resultKiB", "memoryKiB"]], ["settingsOperations", ["maxOperations", "maxLoopIterations"]], ["settingsTimeouts", ["stepTimeoutSeconds", "runTimeoutSeconds"]]].map(([group, keys]) => /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Group, { title: t(group), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "dtb-settings", children: keys.map((key) => /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Numeric, { label: t(key), value: document2.limits && Object.hasOwn(document2.limits, key) ? document2.limits[key] : (key === "stepTimeoutSeconds" ? document2.stepTimeoutSeconds : void 0) ?? DEFAULT_LIMITS[key], min: 1, max: LIMIT_MAX[key], integer: true, hint: "", edit: (value) => edit({ ...document2, limits: { ...document2.limits, [key]: value } }) }, key)) }) }, group)),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Group, { title: t("settingsFiles"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "dtb-settings", children: /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "dtb-setting", children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { children: t("outputDirectory") }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "dtb-control", children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { ref: folderTrigger, type: "button", className: "dtb-folder-trigger", "aria-label": `${t("outputDirectory")}: ${document2.limits?.outputDirectory ?? defaultPath}`, title: document2.limits?.outputDirectory ?? defaultPath, onClick: () => setFolderOpen(true), children: document2.limits?.outputDirectory ?? "builder/output" }) })
      ] }) }) }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(Group, { title: t("environment"), children: [
        (document2.environment ?? []).map(({ alias, env }, index, rows) => {
          const change = (patch) => edit({ ...document2, environment: rows.map((entry, i) => i === index ? { ...entry, ...patch } : entry) });
          const error = rows.some((row, i) => i !== index && row.alias === alias && !!alias) ? t("environmentDuplicate") : !variableName.test(alias) || alias.length > 128 ? t("environmentAliasInvalid") : void 0;
          const names = environmentNames ?? [];
          return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "dtb-pair", children: [
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Text, { label: t("environmentAlias"), value: alias, edit: (alias2) => change({ alias: alias2 }), error }),
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
              ChoiceField,
              {
                caption: t("environmentSource"),
                value: env,
                placeholder: t("environmentPick"),
                onOpen: refreshEnvironmentNames,
                options: [...names.map((name2) => ({ value: name2, label: name2 })), ...env && !names.includes(env) ? [{ value: env, label: `${env} \xB7 ${t("catalogUnavailable")}`, disabled: true }] : []],
                onSelect: (env2) => change({ env: env2 })
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", className: "dtb-icon-button dtb-danger-icon", "aria-label": `${t("remove")} \xB7 ${t("environment")} ${index + 1}`, onClick: () => edit({ ...document2, environment: rows.filter((_, i) => i !== index) }), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Glyph, { name: "remove" }) })
          ] }, index);
        }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "dtb-trailing-actions", children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", disabled: (document2.environment?.length ?? 0) >= 256, onClick: () => edit({ ...document2, environment: [...document2.environment ?? [], { alias: "", env: "" }] }), children: t("addEnvironment") }) })
      ] })
    ] }) }),
    folderOpen && visible && sourceRoot && readOutputFolders && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(OutputFolderDialog, { initialPath: document2.limits?.outputDirectory ?? void 0, defaultPath, t, returnFocus: folderTrigger, readListing: readOutputFolders, onCancel: closeFolder, onChoose: (path) => {
      edit({ ...document2, limits: { ...document2.limits, outputDirectory: path === defaultPath ? null : path } });
      closeFolder();
    } }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Fold, { title: t("toolSettings"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("fieldset", { className: "dtb-stack", disabled: trial.disabled, children: [
      onNameChange && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Text, { label: t("toolName"), value: toolName2 ?? "", edit: onNameChange, error: nameError }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Text, { label: t("description"), value: document2.description, edit: (description) => edit({ ...document2, description }), multi: true }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Group, { title: t("parameters"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ParameterList, { t, entries: document2.parameters, change: parameters, confirmDelete, renderValue: (p) => fixture(p) }) })
    ] }) }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Fold, { title: t("steps"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Steps, { trial: { ...trial, invalidToolFields: document2.invalidToolFields, changeToolArguments, editorVisible: visible, defaultChatComplete: !!document2.defaultChat?.workspaceId && !!document2.defaultChat?.target }, t, models, confirmDelete, steps: document2.steps, change: (steps) => edit({ ...document2, steps }) }) }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Fold, { title: t("result"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("fieldset", { className: "dtb-stack", disabled: trial.disabled, children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "dtb-settings", children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ChoiceField, { caption: t("type"), row: true, value: document2.result.type, options: VALUE_TYPES.map((value) => ({ value, label: t(value) })), onSelect: (value) => edit({ ...document2, result: { ...document2.result, type: value } }) }) }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Text, { label: t("template"), value: document2.result.template, edit: (template) => edit({ ...document2, result: { ...document2.result, template } }), multi: true })
    ] }) })
  ] });
}

// src/client/SourceSettings.tsx
var import_jsx_runtime7 = require("react/jsx-runtime");
function SourceSettings({ t, onChange }) {
  const id = (0, import_react6.useId)();
  const lifetime = (0, import_react6.useRef)(null);
  const pending = (0, import_react6.useRef)(false);
  const dialog = (0, import_react6.useRef)(null);
  const cancel = (0, import_react6.useRef)(null);
  const [status, setStatus] = (0, import_react6.useState)();
  const [busy, setBusy] = (0, import_react6.useState)(true);
  const [error, setError] = (0, import_react6.useState)();
  const [confirmation, setConfirmation] = (0, import_react6.useState)();
  function perform(run, mutation = false) {
    const control = lifetime.current;
    if (!control || control.signal.aborted || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(void 0);
    void run(control.signal).then((next) => {
      if (!control.signal.aborted) {
        setStatus(next);
        if (mutation) onChange?.();
      }
    }).catch((error2) => {
      if (control.signal.aborted) return;
      if (error2 instanceof EditorError && error2.status) {
        setStatus(error2.status);
        if (mutation) onChange?.();
      }
      setError(messageOf(error2));
    }).finally(() => {
      if (lifetime.current === control) {
        pending.current = false;
        if (!control.signal.aborted) setBusy(false);
      }
    });
  }
  const refresh = () => perform((signal) => callEditor("status", {}, signal));
  (0, import_react6.useEffect)(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    pending.current = false;
    refresh();
    return () => {
      controller.abort();
    };
  }, []);
  (0, import_react6.useEffect)(() => {
    if (confirmation && dialog.current && !dialog.current.open) {
      dialog.current.showModal();
      cancel.current?.focus();
    }
  }, [confirmation]);
  function change(target) {
    if (!status || !status.storageAvailable || target === (status.sourceId ?? "")) return;
    const previousWorkspaceId = status.sourceId;
    perform((signal) => target ? callEditor("connect", { workspaceId: target, previousWorkspaceId }, signal) : callEditor("disconnect", { workspaceId: previousWorkspaceId }, signal), true);
  }
  function select(target, trigger) {
    if (busy || !status || !status.storageAvailable || target === (status.sourceId ?? "")) return;
    if (status.sourceId) setConfirmation({ target, trigger });
    else change(target);
  }
  function finish(ok) {
    if (!confirmation) return;
    dialog.current?.close();
    setConfirmation(void 0);
    confirmation.trigger.focus?.();
    if (ok) change(confirmation.target);
  }
  const duplicate = (key, title) => status?.workspaces.some((w) => w.id !== key && w.title === title);
  const name2 = (key) => {
    const title = status?.workspaces.find((w) => w.id === key)?.title ?? key;
    return duplicate(key, title) ? `${title} (${key})` : title;
  };
  const action = confirmation?.target ? "changeSource" : "disconnectSource";
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("section", { className: "dtb-root dtb-source-settings", children: [
    /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(Group, { title: t("sourceWorkspace"), children: [
      status && /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { className: "dtb-settings", children: /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
        ChoiceField,
        {
          caption: t("sourceWorkspace"),
          row: true,
          value: status.sourceId ?? "",
          disabled: busy || !status.storageAvailable,
          onSelect: select,
          options: [
            { value: "", label: t("sourceNone") },
            ...status.workspaces.map((w) => ({ value: w.id, label: w.title, detail: duplicate(w.id, w.title) ? w.id : void 0 })),
            ...status.sourceId && !status.workspaces.some((w) => w.id === status.sourceId) ? [{ value: status.sourceId, label: status.sourceId, disabled: true }] : []
          ]
        }
      ) }),
      busy && /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("small", { role: "status", children: t("busy") }),
      error && /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "dtb-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("p", { role: "alert", className: "dtb-error dtb-notice", children: error }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("button", { type: "button", disabled: busy, onClick: refresh, children: t("retry") })
      ] })
    ] }),
    confirmation && status?.sourceId && /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(
      "dialog",
      {
        ref: dialog,
        className: "dtb-dialog",
        "aria-labelledby": `${id}-title`,
        "aria-describedby": `${id}-detail`,
        onCancel: (event) => {
          event.preventDefault();
          finish(false);
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("h2", { id: `${id}-title`, children: t(action) }),
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("p", { id: `${id}-detail`, children: `${name2(status.sourceId)}${confirmation.target ? ` \u2192 ${name2(confirmation.target)}` : ""}. ${t("sourceWarning")}` }),
          /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("footer", { className: "dtb-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("button", { ref: cancel, type: "button", onClick: () => finish(false), children: t("cancel") }),
            /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("button", { type: "button", className: "dtb-danger", onClick: () => finish(true), children: t(action) })
          ] })
        ]
      }
    )
  ] });
}

// src/client/Workshop.tsx
var import_react7 = require("react");

// src/client/argument-draft.ts
function createDraft(document2) {
  return structuredClone(document2);
}
function saveDraft(draft) {
  const defaultChat = draft.defaultChat === void 0 ? void 0 : resolveChatDestination(draft.defaultChat);
  if (draft.defaultChat !== void 0 && !defaultChat) return { ok: false, stepId: "" };
  const aliases = /* @__PURE__ */ new Set();
  if ((draft.environment?.length ?? 0) > 256) return { ok: false, stepId: "" };
  for (const { alias, env } of draft.environment ?? []) {
    if (alias.length > 128 || !variableName.test(alias) || !environmentName(env) || aliases.has(alias)) return { ok: false, stepId: "" };
    aliases.add(alias);
  }
  function invalid(nodes) {
    for (const node of nodes) {
      if (node.type === "chat" && (!resolveChatDestination(node.options, defaultChat) || !node.options.message.trim())) return node.id;
      if (node.type === "tool" && (toolArgsError(node.options.argsJson) || hasInvalidToolFields(draft, node.id))) return node.id;
      const nested = node.type === "loop" ? node.options.steps : node.type === "if" ? [...node.options.then, ...node.options.otherwise ?? []] : [];
      const found = invalid(nested);
      if (found !== void 0) return found;
    }
  }
  if (draft.stepTimeoutSeconds !== void 0 && (!Number.isSafeInteger(draft.stepTimeoutSeconds) || draft.stepTimeoutSeconds < 1 || draft.stepTimeoutSeconds > MAX_STEP_TIMEOUT_SECONDS)) return { ok: false, stepId: "" };
  try {
    resolveLimits(draft.limits);
  } catch {
    return { ok: false, stepId: "" };
  }
  const stepId = invalid(draft.steps);
  if (stepId !== void 0) return { ok: false, stepId };
  const { versionMeta, environment, defaultChat: _defaultChat, invalidFixtures: _invalid, invalidToolFields: _toolFields, ...rest } = draft;
  const title = versionMeta?.title?.trim() ? versionMeta.title : void 0;
  const description = versionMeta?.description?.trim() ? versionMeta.description : void 0;
  const metadata = { ...title !== void 0 && { title }, ...description !== void 0 && { description } };
  return { ok: true, document: { ...rest, ...environment?.length && { environment }, ...defaultChat && { defaultChat }, ...Object.keys(metadata).length > 0 && { versionMeta: metadata } } };
}
function sameDraft(saved, candidate) {
  if (Object.keys(candidate.invalidFixtures ?? {}).length) return false;
  const a = saveDraft(saved), b = saveDraft(candidate);
  if (!a.ok || !b.ok) return false;
  function canonical(value) {
    if (Array.isArray(value)) return value.map(canonical);
    if (!value || typeof value !== "object") return value;
    return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== void 0).sort(([a2], [b2]) => a2.localeCompare(b2)).map(([k, v]) => [k, canonical(v)]));
  }
  const normal = (doc) => canonical({ ...doc, parameters: doc.parameters.map((p) => ({ ...p, required: !!p.required, description: p.description ?? "" })) });
  return JSON.stringify(normal(a.document)) === JSON.stringify(normal(b.document));
}
function hasInvalidToolFields(draft, id) {
  const invalid = draft?.invalidToolFields;
  return !!invalid && Object.hasOwn(invalid, id) && Object.keys(invalid[id]).length > 0;
}

// src/shared/step-path.ts
function precedingPath(nodes, id) {
  for (const [index, node] of nodes.entries()) {
    if (node.id === id) return [{ node, earlier: nodes.slice(0, index) }];
    const options = node.options;
    for (const branch of ["steps", "then", "otherwise"]) {
      const children = options[branch];
      if (!children) continue;
      const inner = precedingPath(children, id);
      if (inner) return [{ node, earlier: nodes.slice(0, index), branch }, ...inner];
    }
  }
}

// src/client/Workshop.tsx
var import_jsx_runtime8 = require("react/jsx-runtime");
var same = (a, b) => a?.name === b?.name && a?.version === b?.version;
function trialSignature(nodes, id) {
  return JSON.stringify(precedingPath(nodes, id)?.map(({ node, earlier, branch }) => [earlier, branch, !branch ? node : node.type === "loop" ? [node.id, node.options.input, node.options.item] : node.id]));
}
function stepsOf(nodes) {
  return nodes.flatMap((n) => [n, ...n.type === "loop" ? stepsOf(n.options.steps) : n.type === "if" ? stepsOf([...n.options.then, ...n.options.otherwise ?? []]) : []]);
}
function Workshop({ t, sessionId, signal, fileActions, visible = true, subscribeSource, openSettings, bindCommands, registerDirty }) {
  const availabilityId = (0, import_react7.useId)();
  const [foldRevision, setFoldRevision] = (0, import_react7.useState)(0);
  const previouslyVisible = (0, import_react7.useRef)(visible);
  (0, import_react7.useEffect)(() => {
    if (visible && !previouslyVisible.current) setFoldRevision((value) => value + 1);
    previouslyVisible.current = visible;
  }, [visible]);
  const [draftName, setDraftName] = (0, import_react7.useState)();
  const [status, setStatus] = (0, import_react7.useState)();
  const [loadedRoot, setLoadedRoot] = (0, import_react7.useState)();
  const [versions, setVersions] = (0, import_react7.useState)([]);
  const [selected, setSelected] = (0, import_react7.useState)();
  const [draft, setDraft] = (0, import_react7.useState)();
  const [newName, setNewName] = (0, import_react7.useState)("");
  const [namePrompt, setNamePrompt] = (0, import_react7.useState)();
  const nameDialog = (0, import_react7.useRef)(null);
  const nameInput = (0, import_react7.useRef)(null);
  const [templatePrompt, setTemplatePrompt] = (0, import_react7.useState)();
  const [templateName, setTemplateName] = (0, import_react7.useState)("");
  const [savedTemplateStepId, setSavedTemplateStepId] = (0, import_react7.useState)();
  const templateTimer = (0, import_react7.useRef)();
  const templateContext = (0, import_react7.useRef)({});
  const templateDialog = (0, import_react7.useRef)(null);
  const templateInput = (0, import_react7.useRef)(null);
  const [confirmation, setConfirmation] = (0, import_react7.useState)();
  const [busy, setBusy] = (0, import_react7.useState)();
  const [error, setError] = (0, import_react7.useState)();
  const [refreshError, setRefreshError] = (0, import_react7.useState)();
  const dialog = (0, import_react7.useRef)(null);
  const cancelConfirmation = (0, import_react7.useRef)(null);
  const runButton = (0, import_react7.useRef)(null);
  const stopButton = (0, import_react7.useRef)(null);
  const trialFocus = (0, import_react7.useRef)(null);
  const restoreRun = (0, import_react7.useRef)(false);
  const [chatTargets, setChatTargets] = (0, import_react7.useState)([]);
  const [environment, setEnvironment] = (0, import_react7.useState)();
  const environmentLoad = (0, import_react7.useRef)(null);
  const [targets, setTargets] = (0, import_react7.useState)([]);
  const targetLoad = (0, import_react7.useRef)(null);
  const [target, setTarget] = (0, import_react7.useState)();
  const previous = (0, import_react7.useRef)({});
  const origin = (0, import_react7.useRef)(null);
  const [trial, setTrial] = (0, import_react7.useState)();
  const [cancelling, setCancelling] = (0, import_react7.useState)(false);
  const sourceRead = (0, import_react7.useRef)(null);
  const deferredSourceSync = (0, import_react7.useRef)(null);
  const currentOperation = (0, import_react7.useRef)(null);
  const trialOperation = (0, import_react7.useRef)(null);
  const [progress, setProgress] = (0, import_react7.useState)();
  const current = versions.find((v) => same(v.key, selected));
  const saved = (0, import_react7.useMemo)(() => current?.document && createDraft(current.document), [current?.document]);
  const toolName2 = draftName ?? selected?.name ?? "";
  const renaming = !!selected && toolName2 !== selected.name;
  const dirty = draft !== void 0 || renaming;
  const editable = draft ?? saved;
  const prepared = (0, import_react7.useMemo)(() => editable && saveDraft(editable), [editable]);
  const availableScope = status && sessionScope(status, sessionId);
  const scope = availableScope && loadedRoot?.id === availableScope.workspaceId && loadedRoot.root === status?.sourceRoot ? { ...availableScope, ...loadedRoot.root && { expectedSourceRoot: loadedRoot.root } } : void 0;
  const scopeKey = scope ? JSON.stringify([scope, selected]) : "";
  (0, import_react7.useEffect)(() => {
    setSavedTemplateStepId(void 0);
    return () => {
      templateContext.current = {};
      clearTimeout(templateTimer.current);
    };
  }, [scopeKey, visible, signal]);
  const templatePromptActive = !!templatePrompt && visible && templatePrompt.scopeKey === scopeKey;
  (0, import_react7.useEffect)(() => {
    if (templatePromptActive) {
      templateDialog.current?.showModal();
      templateInput.current?.focus();
      templateInput.current?.select?.();
    } else if (templatePrompt) setTemplatePrompt(void 0);
  }, [templatePromptActive, templatePrompt]);
  function closeTemplatePrompt() {
    templateDialog.current?.close();
    templatePrompt?.trigger.focus();
    setTemplatePrompt(void 0);
  }
  function saveTemplate(name2, node, trigger) {
    if (!scope || !visible) return;
    if (stepsOf([node]).some((step) => hasInvalidToolFields(editable, step.id))) {
      setError({ area: "template", message: t("invalidArgumentFields") });
      return;
    }
    const context = templateContext.current;
    void act("template", async (control) => {
      const result = await callEditor("saveTemplate", { ...scope, name: name2, node }, control);
      control.throwIfAborted();
      if (context !== templateContext.current) return;
      if (result.status === "name-taken") {
        if (!templatePrompt) {
          setTemplateName(name2);
          setTemplatePrompt({ node, trigger, scopeKey });
        } else setError({ area: "template", message: t("templateNameTaken") });
      } else {
        if (templatePrompt) closeTemplatePrompt();
        clearTimeout(templateTimer.current);
        setSavedTemplateStepId(node.id);
        templateTimer.current = setTimeout(() => setSavedTemplateStepId(void 0), 2e3);
      }
    });
  }
  function removeTemplate(template, trigger) {
    if (!scope || !visible) return;
    setConfirmation({
      title: t("deleteTemplate"),
      detail: `${template.name}. ${t("templateDeleteHint")}`,
      destructive: true,
      trigger,
      action: () => void act("template", async (control) => {
        await callEditor("deleteTemplate", { ...scope, id: template.id }, control);
      })
    });
  }
  (0, import_react7.useEffect)(() => () => environmentLoad.current?.abort(), [scopeKey, visible, signal]);
  function refreshEnvironmentNames() {
    if (!scope || !visible) return;
    environmentLoad.current?.abort();
    const ctrl = new AbortController();
    environmentLoad.current = ctrl;
    const control = AbortSignal.any([signal, ctrl.signal]);
    void callEditor("environmentNames", scope, control).then((names2) => {
      if (!control.aborted) setEnvironment({ scopeKey, names: names2 });
    }, () => {
      if (!control.aborted) setEnvironment({ scopeKey, names: [] });
    });
  }
  function refreshTargets() {
    if (!scope || !visible) return;
    targetLoad.current?.abort();
    const ctrl = new AbortController();
    targetLoad.current = ctrl;
    const control = AbortSignal.any([signal, ctrl.signal]);
    void callEditor("toolCatalog", scope, control).then((next) => {
      if (!control.aborted && Array.isArray(next)) setTargets(next);
    }, () => {
      if (!control.aborted) setTargets([]);
    });
  }
  const chatLoad = (0, import_react7.useRef)(null);
  (0, import_react7.useEffect)(() => () => chatLoad.current?.abort(), [scopeKey, visible, signal]);
  function refreshChatTargets() {
    if (!scope || !visible) return;
    chatLoad.current?.abort();
    const ctrl = new AbortController();
    chatLoad.current = ctrl;
    const control = AbortSignal.any([signal, ctrl.signal]);
    void callEditor("chatTargets", scope, control).then((next) => {
      if (!control.aborted) setChatTargets(next);
    }, () => {
    });
  }
  (0, import_react7.useEffect)(() => {
    setTargets([]);
    setChatTargets([]);
    return () => targetLoad.current?.abort();
  }, [scope?.expectedSourceRoot, scope?.workspaceId, sessionId]);
  const active = status?.active.find((v) => v.key.name === selected?.name);
  const operation = status && selected && publicationAction(status, { key: selected, digest: current?.digest });
  const names = [.../* @__PURE__ */ new Set([...versions.map((v) => v.key.name), ...(status?.active ?? []).map((v) => v.key.name)])].sort();
  const nameError = renaming ? !validToolName(toolName2) ? t("toolNameHint") : names.includes(toolName2) ? t("toolNameTaken") : void 0 : void 0;
  const parameterNames = editable?.parameters.map((p) => p.name) ?? [];
  const badParameters = parameterNames.some((name2) => name2.length > 128 || !variableName.test(name2)) || new Set(parameterNames).size !== parameterNames.length;
  const variants = versions.filter((v) => v.key.name === selected?.name);
  (0, import_react7.useEffect)(() => {
    if (confirmation && dialog.current && !dialog.current.open) {
      dialog.current.showModal();
      cancelConfirmation.current?.focus();
    }
  }, [confirmation]);
  (0, import_react7.useEffect)(() => {
    if (!busy && restoreRun.current) {
      restoreRun.current = false;
      if (document.activeElement === trialFocus.current) (origin.current?.isConnected ? origin.current : runButton.current)?.focus();
    }
  }, [busy]);
  const copyBase = current?.document && current.digest ? { key: current.key, digest: current.digest } : void 0;
  (0, import_react7.useEffect)(() => {
    if (namePrompt && scope && nameDialog.current && !nameDialog.current.open) {
      nameDialog.current.showModal();
      nameInput.current?.focus();
    }
    if (!scope && namePrompt) setNamePrompt(void 0);
  }, [namePrompt, !!scope]);
  function closeName() {
    nameDialog.current?.close();
    namePrompt?.trigger.focus?.();
    setNamePrompt(void 0);
  }
  function openName(trigger, from) {
    setNewName("");
    setError(void 0);
    setNamePrompt({ trigger, from });
  }
  function addVersion(trigger, from) {
    if (!scope || !selected || busy) return;
    discardBefore(trigger, () => void act("version", async (control) => {
      upsert(await callEditor("createToolVersion", { ...scope, name: selected.name, ...from && { from } }, control), true);
    }));
  }
  function finishConfirmation(accepted) {
    if (!confirmation) return;
    dialog.current?.close();
    setConfirmation(void 0);
    confirmation.trigger?.focus?.();
    if (accepted) confirmation.action();
  }
  function discardBefore(trigger, action) {
    if (!dirty) {
      action();
      return;
    }
    setConfirmation({ trigger, action, title: t("discardTitle"), detail: t("discard") });
  }
  function confirmDelete(label, trigger, action, children = false) {
    setConfirmation({ title: t("remove"), destructive: true, detail: `${label}. ${t(children ? "deleteBranchHint" : "deleteDraftHint")}`, trigger, action });
  }
  function resetTrialFeedback() {
    setTrial(void 0);
    setProgress(void 0);
    setError((previous2) => previous2?.area === "trial" ? void 0 : previous2);
  }
  function select(key) {
    setSelected(key);
    setDraft(void 0);
    setDraftName(void 0);
    previous.current = {};
    setTarget(void 0);
    resetTrialFeedback();
    setCancelling(false);
  }
  async function load(next, control, prior, preserveDraft) {
    control.throwIfAborted();
    const scoped = sessionScope(next, sessionId);
    const list = scoped ? await callEditor("list", { ...scoped, ...next.sourceRoot && { expectedSourceRoot: next.sourceRoot } }, control) : [];
    control.throwIfAborted();
    setStatus(next);
    if (preserveDraft?.()) return;
    setVersions(list);
    setLoadedRoot(scoped && { id: scoped.workspaceId, root: next.sourceRoot });
    const keys = [...list.map((v) => v.key), ...next.active.map((v) => v.key)];
    select(scoped ? keys.find((k) => same(k, prior)) ?? keys.find((k) => k.name === prior?.name) ?? keys[0] : void 0);
  }
  async function act(area, work, runId) {
    if (currentOperation.current || signal.aborted) return;
    sourceRead.current?.abort();
    const ctrl = new AbortController();
    currentOperation.current = ctrl;
    if (runId) trialOperation.current = runId;
    setBusy(area);
    if (area === "refresh") setRefreshError(void 0);
    else setError(void 0);
    const control = AbortSignal.any([signal, ctrl.signal]);
    try {
      await work(control);
    } catch (error2) {
      if (!control.aborted) {
        if (error2 instanceof EditorError && error2.status) setStatus((previous2) => ({ ...error2.status, models: previous2?.models }));
        if (area === "refresh") setRefreshError(messageOf(error2));
        else setError({ area, message: messageOf(error2) });
      }
    } finally {
      if (currentOperation.current === ctrl) {
        currentOperation.current = null;
        trialOperation.current = null;
        if (!signal.aborted) {
          if (runId && stopButton.current && document.activeElement === stopButton.current) {
            restoreRun.current = true;
            trialFocus.current?.focus();
          }
          setBusy(void 0);
          setCancelling(false);
          if (runId) setProgress(void 0);
          const sync = deferredSourceSync.current;
          deferredSourceSync.current = null;
          sync?.();
        }
      }
    }
  }
  const refresh = (prior) => act("refresh", async (s) => load(await callEditor("status", { sessionId }, s), s, prior));
  function requestRefresh(trigger) {
    if (!currentOperation.current && !confirmation && !namePrompt) discardBefore(trigger, () => void refresh(selected));
  }
  const tabState = (0, import_react7.useRef)({ dirty, requestRefresh });
  tabState.current = { dirty, requestRefresh };
  (0, import_react7.useEffect)(() => registerDirty?.(() => !signal.aborted && tabState.current.dirty), [registerDirty, signal]);
  (0, import_react7.useEffect)(() => bindCommands?.({ refresh: () => tabState.current.requestRefresh() }), [bindCommands]);
  (0, import_react7.useEffect)(() => {
    void refresh();
    return () => {
      const op = currentOperation.current;
      currentOperation.current = null;
      op?.abort();
    };
  }, [sessionId, signal]);
  const latest = (0, import_react7.useRef)({ status, dirty, selected });
  latest.current = { status, dirty, selected };
  (0, import_react7.useEffect)(() => {
    function sync() {
      if (signal.aborted) return;
      if (currentOperation.current) {
        deferredSourceSync.current = sync;
        return;
      }
      if (!latest.current.status) return;
      sourceRead.current?.abort();
      const stop = new AbortController();
      sourceRead.current = stop;
      const control = AbortSignal.any([signal, stop.signal]);
      void (async () => {
        const next = await callEditor("status", { sessionId }, control);
        control.throwIfAborted();
        const prior = latest.current;
        if (next.sourceId === prior.status?.sourceId && next.sessionWorkspaceId === prior.status?.sessionWorkspaceId && next.sourceRoot === prior.status?.sourceRoot) {
          setStatus(next);
          return;
        }
        previous.current = {};
        resetTrialFeedback();
        if (!sessionScope(next, sessionId) || prior.dirty) {
          setStatus(next);
          return;
        }
        await load(next, control, prior.selected, () => latest.current.dirty);
      })().catch(() => {
      });
    }
    if (visible && latest.current.status) sync();
    const unsubscribe = subscribeSource?.(sync);
    return () => {
      unsubscribe?.();
      sourceRead.current?.abort();
      if (deferredSourceSync.current === sync) deferredSourceSync.current = null;
    };
  }, [sessionId, signal, visible, subscribeSource]);
  function upsert(view, reset) {
    const list = [...versions.filter((v) => !same(v.key, view.key)), view].sort((a, b) => a.key.name.localeCompare(b.key.name) || a.key.version - b.key.version);
    setVersions(list);
    if (reset) select(view.key);
    else {
      setDraft(void 0);
      if (view.digest !== current?.digest) {
        resetTrialFeedback();
        previous.current = {};
      }
    }
  }
  function link(area, path) {
    if (!scope || !status?.sourceRoot) return;
    try {
      openWorkspaceFile(fileActions, sessionId, status.sourceRoot, path);
    } catch (error2) {
      setError({ area, message: messageOf(error2) });
    }
  }
  function editDraft(next) {
    if (next.invalidToolFields) {
      const ids = new Set(stepsOf(next.steps).filter((step) => step.type === "tool").map((step) => step.id));
      const pending = Object.fromEntries(Object.entries(next.invalidToolFields).filter(([id]) => ids.has(id)));
      next = { ...next, invalidToolFields: Object.keys(pending).length ? pending : void 0 };
    }
    resetTrialFeedback();
    const revised = saveDraft(next);
    if (!prepared?.ok || !revised.ok || JSON.stringify(prepared.document.testValues) !== JSON.stringify(revised.document.testValues) || JSON.stringify(prepared.document.environment) !== JSON.stringify(revised.document.environment) || JSON.stringify(prepared.document.defaultModel) !== JSON.stringify(revised.document.defaultModel) || JSON.stringify(prepared.document.defaultChat) !== JSON.stringify(revised.document.defaultChat) || prepared.document.stepTimeoutSeconds !== revised.document.stepTimeoutSeconds || JSON.stringify(prepared.document.limits) !== JSON.stringify(revised.document.limits) || JSON.stringify(prepared.document.parameters) !== JSON.stringify(revised.document.parameters)) previous.current = {};
    else for (const id of Object.keys(previous.current)) {
      if (trialSignature(prepared.document.steps, id) !== trialSignature(revised.document.steps, id)) delete previous.current[id];
    }
    setDraft(saved && sameDraft(saved, next) ? void 0 : next);
  }
  const pollingId = busy === "trial" && visible && progress?.runId === trialOperation.current ? progress?.runId : void 0;
  (0, import_react7.useEffect)(() => {
    if (!scope || !pollingId) return;
    const ctrl = new AbortController();
    const control = AbortSignal.any([signal, ctrl.signal]);
    let timer;
    async function poll() {
      try {
        const result = await callEditor("trialProgress", { ...scope, runId: pollingId }, control);
        if (!control.aborted && trialOperation.current === pollingId) {
          setProgress((p) => p?.runId === pollingId ? { ...p, stepId: result.stepId } : p);
        }
      } catch {
      }
      if (!control.aborted && trialOperation.current === pollingId) timer = setTimeout(() => void poll(), 350);
    }
    void poll();
    return () => {
      ctrl.abort();
      clearTimeout(timer);
    };
  }, [scopeKey, pollingId, signal]);
  const activePath = pollingId && progress?.stepId ? precedingPath(progress.document.steps, progress.stepId) : void 0;
  const progressText = activePath ? `${t("trialStep")} ${activePath.map(({ node, earlier, branch }) => branch ? `${earlier.length + 1} \u2192 ${t(branch === "steps" ? "loopBody" : branch)}` : `${earlier.length + 1}. ${node.meta?.title?.trim() || t(node.type)}`).join(" \u2192 ")}` : t("busy");
  const stepStatuses = /* @__PURE__ */ new Map();
  for (const row of trial?.steps ?? []) {
    if (row.interrupted) continue;
    if (row.state === "failed") stepStatuses.set(row.id, "error");
    else if (!stepStatuses.has(row.id)) stepStatuses.set(row.id, "success");
  }
  function run(id, trigger, title = t("pipeline")) {
    if (!scope || !current?.digest || !prepared?.ok || busy) return;
    origin.current = trigger ?? runButton.current;
    if (document.activeElement === runButton.current) {
      restoreRun.current = true;
      trialFocus.current?.focus();
    }
    const digest = current.digest;
    setTarget({ id, title });
    setTrial(void 0);
    setCancelling(false);
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = bytes[6] & 15 | 64;
    bytes[8] = bytes[8] & 63 | 128;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    const runId = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    void act("trial", async (control) => {
      if (Object.keys(editable?.invalidFixtures ?? {}).length) throw new Error(t("invalidInput"));
      const path = id ? precedingPath(prepared.document.steps, id) : void 0;
      const eligible = new Set(path?.flatMap((frame) => frame.earlier.map((step) => step.id)) ?? []);
      const selectedOutputs = Object.entries(previous.current).filter(([candidate]) => eligible.has(candidate));
      const inputs = Object.fromEntries(selectedOutputs.map(([step, output]) => [step, output.value]));
      const previousEnvironmentNames = [...new Set(selectedOutputs.flatMap(([, output]) => output.environmentNames ?? []))];
      if (id) previous.current = Object.fromEntries(selectedOutputs);
      const request = { ...scope, key: current.key, digest, document: prepared.document, runId, ...id && {
        stepId: id,
        previous: inputs,
        ...previousEnvironmentNames.length && { previousEnvironmentNames }
      } };
      if (new TextEncoder().encode(JSON.stringify({ action: "trialDraft", ...request })).length > MAX_ENVELOPE_BYTES) throw new Error(t("trialSize"));
      setProgress({ runId, document: request.document });
      const result = await callEditor("trialDraft", request, control);
      if (id && result.output) previous.current = { ...previous.current, [id]: result.output };
      setTrial(result);
    }, runId);
  }
  async function stopTrial() {
    const runId = trialOperation.current;
    if (!scope || !runId || cancelling) return;
    if (document.activeElement === stopButton.current) {
      restoreRun.current = true;
      trialFocus.current?.focus();
    }
    setCancelling(true);
    try {
      const response = await callEditor("cancelTrial", { ...scope, runId }, signal);
      if (!response.requested && trialOperation.current === runId) {
        currentOperation.current?.abort();
        setError({ area: "trial", message: t("cancelled") });
      }
    } catch (error2) {
      if (!signal.aborted && trialOperation.current === runId) {
        setError({ area: "trial", message: messageOf(error2) });
        setCancelling(false);
      }
    }
  }
  const modelOptions = stepsOf(prepared?.ok ? prepared.document.steps : []).flatMap((node) => node.type === "model" ? [node.options] : []);
  const incompleteModel = modelOptions.some((model) => (!model.provider || !model.model) && (!!model.provider || !!model.model || !editable?.defaultModel));
  const invalidModelLimits = modelOptions.some(({ controls }) => {
    const { temperature, maxTokens } = controls ?? {};
    return temperature !== void 0 && (!Number.isFinite(temperature) || temperature < 0 || temperature > 2) || maxTokens !== void 0 && (!Number.isSafeInteger(maxTokens) || maxTokens < 1);
  });
  const preview = !!(scope && selected && (current?.filePresent ?? current?.document));
  const saveBlocked = !!Object.keys(editable?.invalidFixtures ?? {}).length || !dirty || !current?.digest || !prepared?.ok || !!nameError || badParameters || incompleteModel || invalidModelLimits || renaming && (!!active || !current?.digest);
  function save(trigger) {
    if (!scope || !selected || !prepared?.ok || saveBlocked || busy) return;
    if (renaming && current?.digest) {
      const digest = current.digest;
      setConfirmation({ trigger, title: t("renameTitle"), detail: `${selected.name} \u2192 ${toolName2}. ${t("renameWarning")}`, action: () => void act("version", async (control) => {
        const result = await callEditor("renameTool", { ...scope, key: selected, name: toolName2, digest, document: prepared.document }, control);
        setVersions(result.versions);
        select(result.view.key);
      }) });
    } else void act("version", async (control) => upsert(await callEditor("save", { ...scope, key: selected, digest: current?.digest ?? "", document: prepared.document }, control), false));
  }
  const controlsDisabled = !!busy;
  const feedback = (area) => /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)(import_jsx_runtime8.Fragment, { children: [
    busy === area && area !== "trial" && (area !== "refresh" || !!status) && /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("small", { role: "status", children: t("busy") }),
    error?.area === area && /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("div", { role: "alert", className: "dtb-error dtb-notice", children: error.message })
  ] });
  const renderTrial = (id) => {
    if (!target) return null;
    if (id && !target.id) {
      const rows = trial?.steps?.filter((row) => row.id === id) ?? [];
      if (!rows.length) return null;
      return /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("div", { className: "dtb-stack", "aria-live": "polite", children: rows.map((row, index) => /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { className: "dtb-stack", children: [
        /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("strong", { className: "dtb-trial-status", "data-outcome": row.state, children: [
          t("report"),
          ": ",
          t(row.state),
          row.iterations.length > 0 && ` \xB7 ${t("iteration")} ${row.iterations.map((i) => i + 1).join(".")}`,
          row.branch && ` \xB7 ${t(row.branch)}`
        ] }),
        row.output !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("pre", { children: row.output === "" ? t("emptyOutput") : row.output }),
        row.error !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("pre", { className: "dtb-error", children: row.error }),
        row.truncated && /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("small", { className: "dtb-notice", children: t("previewTruncated") })
      ] }, index)) });
    }
    if (target.id !== id) return null;
    return /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)(import_jsx_runtime8.Fragment, { children: [
      error?.area === "trial" && feedback("trial"),
      trial && /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { className: "dtb-stack", "aria-live": "polite", children: [
        /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { className: "dtb-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("strong", { className: "dtb-trial-status", "data-outcome": trial.outcome.status, children: [
            t("report"),
            " \xB7 ",
            target?.title,
            ": ",
            t(trial.outcome.status)
          ] }),
          trial.log.status === "saved" && /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("button", { type: "button", onClick: () => link("trial", trial.log.path), children: t("log") })
        ] }),
        trial.log.status === "error" && /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("p", { className: "dtb-error dtb-notice", children: [
          t("logError"),
          ": ",
          trial.log.error
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("pre", { className: trial.outcome.status === "success" ? void 0 : "dtb-error", children: trial.outcome.status === "success" ? JSON.stringify(trial.outcome.result, null, 2) : trial.outcome.error }),
        !id && !!trial.steps?.length && /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("small", { className: "dtb-notice", children: t("openStepResults") }),
        trial.eventsTruncated && /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("small", { className: "dtb-notice", children: t("truncated") })
      ] })
    ] });
  };
  const brief = (text) => /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("p", { className: "dtb-muted", children: text });
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(MenuVisibility.Provider, { value: visible, children: /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("section", { className: "dtb-root dtb-workshop", "aria-label": t("title"), children: [
    /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("header", { className: "dtb-bar", children: [
      /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("div", { className: "dtb-tool-picker", children: /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
        Choice,
        {
          label: t("tool"),
          placeholder: t("chooseTool"),
          disabled: !scope || controlsDisabled,
          value: scope ? selected?.name ?? "" : "",
          options: scope ? names.map((value) => ({ value, label: value })) : [],
          onSelect: (name2, trigger) => {
            if (scope && name2 !== selected?.name) discardBefore(trigger, () => select(versions.find((v) => v.key.name === name2)?.key ?? status?.active.find((v) => v.key.name === name2)?.key));
          },
          actions: scope && [{ label: t("createAction"), onSelect: (trigger) => openName(trigger) }, { label: t("duplicateAction"), disabled: !copyBase, onSelect: (trigger) => {
            if (copyBase) openName(trigger, copyBase);
          } }]
        }
      ) }),
      /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { className: "dtb-header-actions", children: [
        /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
          Choice,
          {
            label: t("version"),
            disabled: !scope || controlsDisabled,
            value: scope && selected ? String(selected.version) : "",
            options: scope ? [
              ...variants.map((v) => ({ value: String(v.key.version), label: `v${v.key.version}`, detail: v.document ? v.document.versionMeta?.title?.trim() || void 0 : t("noFile") })),
              ...selected && !variants.some((v) => same(v.key, selected)) ? [{ value: String(selected.version), label: `v${selected.version}`, detail: t("noFile") }] : []
            ] : [],
            onSelect: (value, trigger) => {
              if (scope && selected && value !== String(selected.version)) discardBefore(trigger, () => select({ ...selected, version: Number(value) }));
            },
            actions: scope && selected && [
              { label: t("createAction"), onSelect: (trigger) => addVersion(trigger) },
              { label: t("duplicateAction"), disabled: !copyBase, onSelect: (trigger) => {
                if (copyBase) addVersion(trigger, copyBase);
              } }
            ]
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("span", { className: "dtb-icon-hint", children: [
          /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("button", { type: "button", className: "dtb-icon-button", "aria-label": t("previewFile"), disabled: !preview || controlsDisabled, onClick: () => {
            if (preview && selected) link("version", pipelinePath(selected));
          }, children: /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(Glyph, { name: "eye", size: 16 }) }),
          /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { className: "dtb-tooltip", "aria-hidden": "true", children: t("previewFile") })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("span", { className: "dtb-icon-hint", children: [
          /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("button", { type: "button", className: "dtb-icon-button", "aria-label": t("refresh"), disabled: controlsDisabled, onClick: (e) => requestRefresh(e.currentTarget), children: /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(Glyph, { name: "refresh", size: 15 }) }),
          !controlsDisabled && /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { "aria-hidden": "true", className: "dtb-tooltip", children: t("refresh") })
        ] })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("div", { className: "dtb-workshop-scroll", children: /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { className: "dtb-content dtb-stack", children: [
      feedback("refresh"),
      !templatePromptActive && feedback("template"),
      !status && busy === "refresh" && /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("div", { className: "dtb-initial", role: "status", children: t("busy") }),
      refreshError && /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { className: status ? "dtb-row" : "dtb-initial", children: [
        /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("p", { role: "alert", className: "dtb-error dtb-notice", children: refreshError }),
        /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("button", { type: "button", disabled: controlsDisabled, onClick: (e) => requestRefresh(e.currentTarget), children: t("retry") })
      ] }),
      status?.issues.filter((i) => !i.name || i.name === selected?.name).map((i) => /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("div", { className: "dtb-error", role: "alert", children: i.message }, i.name)),
      status && !scope && /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("p", { className: "dtb-muted", children: [
        status.sourceId ? `${t("connectedTo")} ${status.workspaces.find((w) => w.id === status.sourceId)?.title ?? status.sourceId}. ` : `${t("sourceUnset")} `,
        openSettings ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("button", { className: "dtb-settings-link", type: "button", onClick: openSettings, children: t("changeInSettings") }) : t("changeInSettings")
      ] }),
      status && !scope && dirty && /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("details", { className: "dtb-stack", children: [
        /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("summary", { children: t("recoverDraft") }),
        /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("small", { children: t("recoverDraftHint") }),
        /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("pre", { children: JSON.stringify(draftName === void 0 ? draft : { name: draftName, ...editable }, null, 2) })
      ] }),
      scope && status && /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)(import_jsx_runtime8.Fragment, { children: [
        names.length === 0 && brief(t("noTools")),
        selected && /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { className: "dtb-stack", children: [
          current?.issue && /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("div", { className: "dtb-error", role: "alert", children: current.issue.message }),
          !current && brief(t("noFile")),
          editable && /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(PipelineEditor, { sourceRoot: status.sourceRoot, visible, savedTemplateStepId: visible ? savedTemplateStepId : void 0, environmentNames: environment?.scopeKey === scopeKey ? environment.names : void 0, refreshEnvironmentNames, templateActions: {
            save: saveTemplate,
            remove: removeTemplate,
            list: (control) => callEditor("listTemplates", scope, AbortSignal.any([signal, control])),
            read: (id, control) => callEditor("readTemplate", { ...scope, id }, AbortSignal.any([signal, control]))
          }, readOutputFolders: (path, control) => callEditor("outputFolders", { ...scope, ...path && { path } }, AbortSignal.any([signal, control])), t, version: selected.version, document: editable, edit: editDraft, disabled: controlsDisabled, stepStatus: (id) => stepStatuses.get(id) ?? "neutral", onTest: run, renderTrial, onStop: () => void stopTrial(), testDisabled: !prepared?.ok, testing: busy === "trial" ? target?.id : void 0, cancelling, toolName: toolName2, onNameChange: (name2) => setDraftName(name2 === selected.name ? void 0 : name2), nameError, models: status.models, targets, formScope: scopeKey, readToolForm: (name2, control) => callEditor("toolForm", { ...scope, name: name2 }, AbortSignal.any([signal, control])), refreshTargets, chatTargets, refreshChatTargets, confirmDelete }, `${selected.name}:${selected.version}:${foldRevision}:${scope.expectedSourceRoot}`)
        ] }),
        current?.document && /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("section", { className: "dtb-group dtb-section-divider", title: t("trial"), children: [
          /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { className: "dtb-setting", ref: trialFocus, tabIndex: -1, "aria-label": t("trial"), children: [
            /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { children: t("trial") }),
            /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("button", { type: "button", ref: runButton, disabled: controlsDisabled || !prepared?.ok, onClick: () => run(), children: t("run") })
          ] }),
          busy === "trial" && trialOperation.current && /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { className: "dtb-trial-progress", children: [
            /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("button", { type: "button", ref: stopButton, disabled: cancelling, onClick: () => void stopTrial(), children: t(cancelling ? "cancelling" : "stop") }),
            /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("small", { "aria-live": "polite", children: cancelling ? t("cancelling") : progressText })
          ] }),
          renderTrial()
        ] })
      ] })
    ] }) }),
    scope && status && selected && /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("footer", { className: "dtb-workshop-footer", children: [
      /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { className: "dtb-row dtb-workshop-actions", children: [
        /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("span", { className: "dtb-publication", children: [
          /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { children: t("available") }),
          /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
            Toggle,
            {
              label: t("available"),
              checked: !!active,
              disabled: controlsDisabled || !operation || !status.storageAvailable || !active && dirty,
              onChange: () => operation && void act("publish", async (control) => {
                const next = operation.action === "activate" ? await callEditor("activate", { ...scope, key: operation.key, digest: operation.digest }, control) : await callEditor("deactivate", { ...scope, name: operation.name }, control);
                setStatus({ ...next, models: status.models });
              })
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("button", { type: "button", className: "dtb-primary", disabled: controlsDisabled || saveBlocked, onClick: (e) => save(e?.currentTarget), children: t("save") })
      ] }),
      renaming && active && /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("small", { children: t("renameOff") }),
      feedback("version"),
      feedback("publish")
    ] }),
    namePrompt && scope && /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)(
      "dialog",
      {
        ref: nameDialog,
        className: "dtb-dialog",
        "aria-labelledby": `${availabilityId}-new-title`,
        onCancel: (event) => {
          event.preventDefault();
          if (!busy) closeName();
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("h2", { id: `${availabilityId}-new-title`, children: t(namePrompt.from ? "duplicateAction" : "createAction") }),
          /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("form", { className: "dtb-stack", onSubmit: (event) => {
            event.preventDefault();
            if (busy || !validToolName(newName) || names.includes(newName)) return;
            void act("create", async (control) => {
              const view = await callEditor("createTool", { ...scope, name: newName, ...namePrompt.from && { from: namePrompt.from } }, control);
              closeName();
              upsert(view, true);
            });
          }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
              "input",
              {
                ref: nameInput,
                "aria-label": t("newTool"),
                "aria-describedby": `${availabilityId}-new-hint`,
                "aria-invalid": !!newName && (!validToolName(newName) || names.includes(newName) || error?.area === "create"),
                maxLength: 64,
                disabled: controlsDisabled,
                placeholder: t("newTool"),
                value: newName,
                onChange: (event) => {
                  setNewName(event.target.value);
                  setError(void 0);
                }
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("small", { id: `${availabilityId}-new-hint`, children: t(names.includes(newName) ? "toolNameTaken" : "toolNameHint") }),
            dirty && /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("small", { children: t("createDiscardHint") }),
            feedback("create"),
            /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("footer", { className: "dtb-row", children: [
              /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("button", { type: "button", disabled: controlsDisabled, onClick: closeName, children: t("cancel") }),
              /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("button", { type: "submit", className: "dtb-primary", disabled: controlsDisabled || !validToolName(newName) || names.includes(newName), children: t(namePrompt.from ? "duplicateAction" : "createAction") })
            ] })
          ] })
        ]
      }
    ),
    templatePromptActive && templatePrompt && /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)(
      "dialog",
      {
        ref: templateDialog,
        className: "dtb-dialog",
        "aria-labelledby": `${availabilityId}-template`,
        onCancel: (event) => {
          event.preventDefault();
          if (!busy) closeTemplatePrompt();
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("h2", { id: `${availabilityId}-template`, children: t("templateNameTaken") }),
          /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("form", { className: "dtb-stack", onSubmit: (event) => {
            event.preventDefault();
            if (!busy && templateName.trim()) saveTemplate(templateName, templatePrompt.node, templatePrompt.trigger);
          }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
              "input",
              {
                ref: templateInput,
                "aria-label": t("templateName"),
                value: templateName,
                maxLength: 256,
                disabled: !!busy,
                onChange: (event) => {
                  setTemplateName(event.currentTarget.value);
                  setError(void 0);
                }
              }
            ),
            feedback("template"),
            /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("footer", { className: "dtb-row", children: [
              /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("button", { type: "button", disabled: !!busy, onClick: closeTemplatePrompt, children: t("cancel") }),
              /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("button", { type: "submit", className: "dtb-primary", disabled: !!busy || !templateName.trim(), children: t("save") })
            ] })
          ] })
        ]
      }
    ),
    confirmation && /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)(
      "dialog",
      {
        ref: dialog,
        className: "dtb-dialog",
        "aria-labelledby": `${availabilityId}-dialog`,
        "aria-describedby": `${availabilityId}-detail${confirmation.discard ? ` ${availabilityId}-discard` : ""}`,
        onCancel: (e) => {
          e.preventDefault();
          finishConfirmation(false);
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { className: "dtb-dialog-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("h2", { id: `${availabilityId}-dialog`, children: confirmation.title }),
            /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("button", { type: "button", className: "dtb-icon-button", "aria-label": t("close"), onClick: () => finishConfirmation(false), children: "\xD7" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("p", { id: `${availabilityId}-detail`, children: confirmation.detail }),
          confirmation.discard && /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("p", { id: `${availabilityId}-discard`, children: t("discard") }),
          /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("footer", { className: "dtb-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("button", { type: "button", ref: cancelConfirmation, onClick: () => finishConfirmation(false), children: t("cancel") }),
            /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("button", { type: "button", className: confirmation.destructive ? "dtb-danger" : "dtb-primary", onClick: () => finishConfirmation(true), children: confirmation.title })
          ] })
        ]
      }
    )
  ] }) });
}

// src/client/styles.css
var styles_default = ".dtb-root{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);height:100%;min-height:0;min-width:0;overflow:auto;font:inherit;font-size:var(--dsh-content-font-size-secondary,13px);line-height:1.5}\n.dtb-root *{box-sizing:border-box}\n.dtb-bar{position:sticky;inset-block-start:0;z-index:1;display:flex;align-items:center;justify-content:space-between;gap:4px;min-height:38px;padding:0 6px 0 16px;border-bottom:.5px solid var(--dsw-alias-border-l3);background:var(--dsw-specific-sidebar-fill,var(--dsw-alias-bg-base))}\n.dtb-content{padding:12px;max-width:880px;margin-inline:auto;container-type:inline-size}\n.dtb-stack{display:flex;flex-direction:column;gap:10px;min-width:0}\n.dtb-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;min-width:0}\n.dtb-field{display:grid;gap:8px;min-width:0;font-size:14px;line-height:22px}\n.dtb-field>span:first-child,.dtb-muted{color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}\n.dtb-control{display:block;min-width:0}\n.dtb-field .dtb-control>:is(input:not([type=checkbox]),textarea){width:100%}\n.dtb-settings{min-width:0;padding-inline:12px;border:.5px solid var(--dsw-alias-border-l3);border-radius:16px;container-type:inline-size}\n.dtb-setting{display:flex;justify-content:space-between;min-width:0;min-height:48px;align-items:center;gap:8px 12px;padding-block:6px;overflow-wrap:anywhere;font-size:14px;line-height:22px}\n.dtb-settings>.dtb-setting+.dtb-setting{border-block-start:.5px solid var(--dsw-alias-border-l3)}\n.dtb-setting>.dtb-control{max-width:65%;text-align:end}\n.dtb-setting .dtb-control>input:not([type=checkbox]){width:100%}\n.dtb-root :where(button,input,textarea){font:inherit;color:inherit;min-width:0;max-width:100%}\n.dtb-root :where(button){border:.5px solid var(--dsw-alias-border-l3);background:transparent;min-height:28px;border-radius:var(--dsw-radius-sm,6px);padding:2px 10px;font-size:12px;line-height:18px;cursor:pointer}\n.dtb-root :where(button:not(:disabled)):hover{background:var(--dsw-alias-interactive-bg-hover)}\n.dtb-root :where(button,input,select,textarea):disabled{opacity:.4;cursor:default}\n.dtb-root :where(button,input,select,textarea):focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}\n.dtb-root :where(input:not([type=checkbox]),select,textarea){background:var(--dsw-alias-bg-base);border:.5px solid var(--dsw-alias-border-l4,var(--dsw-alias-border-l3));border-radius:var(--dsw-radius-sm,6px);min-height:32px;padding:4px 10px;font-size:14px;line-height:22px}\n.dtb-root :where(input:not([type=checkbox]),textarea):focus-visible{border-color:var(--dsw-alias-state-business-primary)}\n.dtb-root input[type=checkbox]{width:14px;height:14px;accent-color:var(--dsw-alias-state-business-primary);vertical-align:middle}\n.dtb-root [aria-invalid=true]{border-color:var(--dsw-alias-state-error-primary)}\n.dtb-root textarea{display:block;resize:vertical;min-height:112px;padding:12px;border-radius:16px;line-height:24px}\n.dtb-root textarea.dtb-code{font-family:var(--dsw-font-family-mono,monospace)}\n.dtb-root :where(fieldset){min-width:0;margin:0;padding:0;border:0}\n.dtb-group{min-width:0}\n.dtb-group>h3{margin:0 0 8px;font-size:16px;line-height:24px;font-weight:500;overflow-wrap:anywhere}\n.dtb-group>fieldset{display:flex;flex-direction:column;gap:10px}\n.dtb-branch{padding:8px;border-radius:12px;background:var(--dsw-alias-bg-layer-2);border-inline-start:.5px solid var(--dsw-alias-border-l3)}\n.dtb-branch>h3{font-size:14px;line-height:22px}\n.dtb-branch .dtb-branch{padding-inline-start:0;border-inline-start:0;border-block-start:.5px solid var(--dsw-alias-border-l3);padding-block-start:8px}\n.dtb-node{min-width:0;padding:10px;border:.5px solid var(--dsw-alias-border-l3);border-radius:16px;background:var(--dsw-alias-bg-layer-1)}\n.dtb-node-head{display:flex;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;gap:6px;min-width:0}\n.dtb-node-head>.dtb-disclosure{flex:1 1 11ch}\n.dtb-node-actions{margin-inline-start:auto;display:flex;gap:2px;flex-shrink:0}\n.dtb-root :is(.dtb-icon-button,.dtb-disclosure){display:inline-flex;align-items:center;gap:6px;border:0;background:transparent}\n.dtb-root .dtb-icon-button{justify-content:center;flex:none;width:28px;height:28px;padding:0;color:var(--dsw-alias-label-tertiary)}\n.dtb-root :is(.dtb-icon-button,.dtb-disclosure):hover:not(:disabled){color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover)}\n.dtb-root .dtb-danger-icon:hover:not(:disabled){color:var(--dsw-alias-state-error-primary)}\n.dtb-root .dtb-disclosure{text-align:start;padding-inline:4px;overflow-wrap:anywhere}\n.dtb-disclosure>svg{flex:none}\n.dtb-disclosure[aria-expanded=false]>svg{transform:rotate(-90deg)}\n.dtb-step-heading{display:grid;font-weight:400;min-width:0}\n.dtb-step-heading>small{color:var(--dsw-alias-label-secondary)}\n.dtb-node-body{margin-top:12px;gap:12px}\n.dtb-node-body[hidden]{display:none}\n.dtb-item+.dtb-item,.dtb-pair+.dtb-pair{border-top:.5px solid var(--dsw-alias-border-l3);padding-top:8px}\n.dtb-new-tool>input{flex:1 1 12ch}\n.dtb-setting .dtb-publication{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:8px}\n.dtb-root button.dtb-switch{flex:none;display:inline-flex;align-items:center;width:36px;height:20px;min-height:0;padding:2px;border:0;border-radius:999px;corner-shape:round;background:var(--dsw-alias-border-l3);transition:background .12s}\n.dtb-root button.dtb-switch[aria-checked=true]{background:var(--dsw-alias-brand-primary)}\n.dtb-root button.dtb-switch:disabled{opacity:.5}\n.dtb-switch>span{width:16px;height:16px;border-radius:50%;corner-shape:round;background:var(--dsw-alias-switch-thumb,var(--dsw-alias-bg-base));transition:transform .12s}\n.dtb-switch[aria-checked=true]>span{transform:translateX(16px);background:var(--dsw-alias-label-primary-foreground,var(--dsw-alias-bg-base))}\n.dtb-badge{background:var(--dsw-alias-bg-module-platform);border-radius:999px;corner-shape:round;padding:1px 8px;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:17px;font-weight:500}\n.dtb-error{color:var(--dsw-alias-state-error-primary);overflow-wrap:anywhere;white-space:pre-wrap}\n.dtb-root small{font-size:12px;line-height:18px;overflow-wrap:anywhere}\n.dtb-root small:not(.dtb-error){color:var(--dsw-alias-label-secondary)}\n.dtb-root pre{max-height:260px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;margin:0;padding:12px 16px;border:.5px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-markdown-code-block,var(--dsw-alias-bg-layer-1));border-radius:var(--dsw-radius-lg,10px);font-size:12px}\n.dtb-root p{margin:0}\n.dtb-control>small{display:block;margin-block-start:4px}\n.dtb-new-tool>small{flex:1 0 100%}\n.dtb-root :is(.dtb-primary,.dtb-danger,.dtb-dialog footer button){min-height:36px;padding:4px 14px;border-radius:var(--dsw-radius-md,8px);font-size:14px;line-height:22px}\n.dtb-root .dtb-primary{background:var(--dsw-alias-button-primary-fill,var(--dsw-alias-label-primary));color:var(--dsw-alias-label-primary-foreground,var(--dsw-alias-bg-base));border-color:transparent}\n.dtb-root .dtb-primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover,var(--dsw-alias-label-secondary))}\n.dtb-root .dtb-danger{background:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-label-primary-foreground,var(--dsw-alias-bg-base));border-color:transparent}\n.dtb-root .dtb-danger:hover:not(:disabled){background:var(--dsw-alias-state-error-hover,var(--dsw-alias-state-error-primary))}\n.dtb-choice-wrap{display:inline-block;max-width:100%;min-width:0;vertical-align:middle}\n.dtb-root .dtb-choice{display:flex;align-items:center;gap:6px;min-height:32px;border:0;border-radius:18px;padding:3px 8px;font-size:14px;line-height:22px;text-align:start}\n.dtb-choice>span{min-width:0;overflow-wrap:anywhere}\n.dtb-choice>svg{flex:none;color:var(--dsw-alias-label-tertiary)}\n.dtb-root .dtb-choice[aria-expanded=true]{background:var(--dsw-alias-interactive-bg-hover)}\n.dtb-choice-menu{box-sizing:border-box;position:fixed;inset:auto;margin:0;padding:4px;width:max-content;max-width:min(280px,calc(100vw - 16px));min-width:min(108px,calc(100vw - 16px));overflow:auto;overscroll-behavior:contain;border:.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-lg,10px);background:var(--dsw-alias-bg-overlay,var(--dsw-alias-bg-layer-2));box-shadow:0 4px 20px rgb(0 0 0 / 14%);color:var(--dsw-alias-label-primary);font:inherit}\n.dtb-root .dtb-choice-menu button{display:flex;justify-content:space-between;gap:8px;text-align:start;width:100%;min-height:32px;border:0;padding:4px 8px;overflow-wrap:anywhere}\n.dtb-choice-menu button small{display:block}\n.dtb-choice-mark{color:var(--dsw-alias-state-business-primary)}\n@container (max-width:290px){\n .dtb-setting{flex-wrap:wrap;gap:4px 8px;padding-block:8px}\n .dtb-setting>.dtb-control{max-width:100%;min-width:0;text-align:start}\n .dtb-setting .dtb-publication{justify-content:flex-start}\n}\n.dtb-bar>strong{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.dtb-icon-hint{position:relative;display:flex;flex:none}\n.dtb-tooltip{visibility:hidden;pointer-events:none;position:absolute;inset-block-start:100%;inset-inline-end:0;z-index:2;width:max-content;max-width:180px;padding:4px 8px;border:.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm,6px);background:var(--dsw-alias-bg-overlay,var(--dsw-alias-bg-layer-1));color:var(--dsw-alias-label-primary)}\n.dtb-icon-hint:hover .dtb-tooltip,.dtb-icon-hint:focus-within .dtb-tooltip{visibility:visible;transition:visibility 0s .5s}\n.dtb-dialog{box-sizing:border-box;width:min(380px,calc(100% - 32px));max-height:calc(100% - 32px);overflow:auto;padding:20px 24px;margin:auto;border:.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-xl,16px);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;overflow-wrap:anywhere}\n.dtb-dialog::backdrop{background:var(--dsw-alias-bg-mask-1)}\n.dtb-dialog h2{margin:0 0 12px;font-size:16px;line-height:24px;font-weight:500}\n.dtb-dialog p{font-size:14px;line-height:22px}\n.dtb-root .dtb-dialog p+p{margin-block-start:8px}\n.dtb-dialog footer{justify-content:flex-end;margin-block-start:16px}\n\n.dtb-initial{display:grid;justify-items:center;gap:12px;padding:24px 8px;text-align:center;color:var(--dsw-alias-label-secondary)}\n.dtb-notice{display:block;padding:6px 12px;border-radius:var(--dsw-radius-sm,6px);background:var(--dsw-alias-bg-layer-1);font-size:12px;line-height:18px;overflow-wrap:anywhere}\n.dtb-dialog-head{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}\n.dtb-dialog-head>.dtb-icon-button{font-size:20px}\n.dtb-trial-status{display:inline-flex;align-items:center;gap:8px}\n.dtb-trial-status::before{content:'';width:8px;height:8px;border-radius:50%;background:var(--dsw-alias-label-tertiary);flex:none}\n.dtb-trial-status[data-outcome=success]::before{background:var(--dsw-alias-state-success-primary,var(--dsw-alias-state-business-primary))}\n.dtb-trial-status:is([data-outcome=error],[data-outcome=timeout])::before{background:var(--dsw-alias-state-error-primary)}\n\n.dtb-pair{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto;gap:8px;align-items:start}\n.dtb-pair>.dtb-icon-button{align-self:start;margin-top:30px}\n.dtb-node-actions .dtb-tooltip{inset-inline-end:0}\n.dtb-icon-hint:has(>button:disabled) .dtb-tooltip{visibility:hidden;transition:none}\n@container (max-width:290px){.dtb-pair{grid-template-columns:minmax(0,1fr) auto}.dtb-pair>.dtb-field{grid-column:1}.dtb-pair>.dtb-icon-button{grid-column:2;grid-row:1}}\n\n.dtb-source-settings{height:auto;overflow:visible;background:transparent}\n.dtb-root .dtb-settings-link{display:inline;padding:0;border:0;min-height:0;font:inherit;color:var(--dsw-alias-state-business-primary);text-decoration:underline}\n\n.dtb-choice-separator{border-top:.5px solid var(--dsw-alias-border-l3);margin:4px}\n\n.dtb-workshop{display:flex;flex-direction:column;overflow:hidden}\n.dtb-workshop>.dtb-bar{position:relative;flex:none}\n.dtb-workshop-scroll{flex:1;min-height:0;overflow:auto}\n.dtb-workshop-footer{flex:none;padding:10px 12px;border-top:.5px solid var(--dsw-alias-border-l4);background:var(--dsw-alias-bg-base)}\n.dtb-workshop-actions{justify-content:flex-end;column-gap:12px}\n.dtb-publication,.dtb-parameter-actions{display:inline-flex;align-items:center;gap:6px}\n\n.dtb-workshop>.dtb-bar{flex-wrap:wrap;padding-block:3px}\n.dtb-tool-picker{flex:1 1 7ch;min-width:0}\n.dtb-tool-picker .dtb-choice{max-width:100%}\n.dtb-tool-picker .dtb-choice>span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.dtb-header-actions{display:flex;align-items:center;gap:4px;flex:none;margin-inline-start:auto}\n\n.dtb-trailing-actions{display:flex;justify-content:flex-end;min-width:0}\n\n.dtb-section-divider{border-block-start:.5px solid var(--dsw-alias-border-l3);padding-block-start:16px;margin-block-start:6px}\n.dtb-root .dtb-settings-disclosure{font:inherit;padding-inline:0}\n.dtb-settings-body[hidden]{display:none}\n\n.dtb-settings>.dtb-setting{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,45%)}\n.dtb-settings>.dtb-setting>.dtb-control{width:100%;max-width:none;text-align:start}\n.dtb-settings .dtb-choice-wrap,.dtb-settings .dtb-choice,.dtb-root .dtb-folder-trigger{width:100%}\n.dtb-settings .dtb-choice,.dtb-root .dtb-folder-trigger{height:32px;min-height:32px;background:var(--dsw-alias-bg-layer-1);border-radius:var(--dsw-radius-sm,6px)}\n.dtb-settings .dtb-choice>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}\n.dtb-root .dtb-folder-trigger{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:start;font-size:14px}\n.dtb-folder-path{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.dtb-folder-list{display:flex;flex-direction:column;max-height:40vh;overflow:auto;border:.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm,6px)}\n.dtb-root .dtb-folder-list button{flex:none;display:flex;align-items:center;gap:6px;min-height:32px;border:0;text-align:start;font-size:14px}\n.dtb-folder-list button span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.dtb-folder-list button svg{flex:none;color:var(--dsw-alias-label-secondary)}\n.dtb-folder-list button[aria-current=location] svg{color:var(--dsw-alias-state-business-primary)}\n.dtb-root .dtb-folder-list .dtb-folder-child{padding-inline-start:26px}\n.dtb-root .dtb-folder-list button:focus-visible{outline-offset:-2px}\n@container (max-width:290px){.dtb-settings>.dtb-setting{grid-template-columns:minmax(0,1fr)}.dtb-settings>.dtb-setting>.dtb-control{width:100%}}\n.dtb-template-row{display:flex;align-items:center;min-width:0}\n.dtb-root .dtb-template-row>button:first-child{min-width:0;flex:1;overflow-wrap:anywhere}\n.dtb-root .dtb-template-row .dtb-template-trash{flex:none;width:32px;min-width:32px;justify-content:center;align-items:center;padding:0;opacity:0}\n.dtb-template-row:hover .dtb-template-trash,.dtb-template-row:focus-within .dtb-template-trash{opacity:1}\n@media (hover:none){.dtb-root .dtb-template-row .dtb-template-trash{opacity:1}}\n\n.dtb-root .dtb-icon-button.dtb-saved-icon{color:var(--dsw-alias-state-success-primary,var(--dsw-alias-state-business-primary))}\n\n.dtb-trial-progress{display:flex;align-items:center;gap:8px;flex-wrap:wrap}\n.dtb-step-dot{width:8px;height:8px;border-radius:50%;background:var(--dsw-alias-label-tertiary);flex:none}\n.dtb-step-dot[data-outcome=success]{background:var(--dsw-alias-state-success-primary,var(--dsw-alias-state-business-primary))}\n.dtb-step-dot[data-outcome=error]{background:var(--dsw-alias-state-error-primary)}\n";

// src/client/index.tsx
var import_jsx_runtime9 = require("react/jsx-runtime");
var name = COMPONENT_ID;
var inject = ["sidebarRightTabs", "sidebarRight", "slots", "locale"];
var seat = "sidebar.right.pane.tab";
function apply(ctx) {
  ctx.effect(() => ctx.locale.register(COMPONENT_ID, "en", en_default.messages));
  ctx.effect(() => ctx.locale.register(COMPONENT_ID, "ru", ru_default.messages));
  const t = ctx.locale.bind(COMPONENT_ID);
  const dirtyByTab = /* @__PURE__ */ new Map();
  const tabKey = (sessionId, tabId) => JSON.stringify([sessionId, tabId]);
  ctx.effect(() => ctx.sidebarRight.registerCloseHandler(COMPONENT_ID, (sessionId, tab) => {
    if (dirtyByTab.get(tabKey(sessionId, tab.id))?.() && !window.confirm(`${t("discardTitle")}

${t("discard")}`)) {
      throw new Error(t("cancel"));
    }
  }));
  const sourceListeners = /* @__PURE__ */ new Set();
  const subscribeSource = (listener) => {
    sourceListeners.add(listener);
    return () => {
      sourceListeners.delete(listener);
    };
  };
  const notifySource = () => {
    for (const listener of sourceListeners) listener();
  };
  function Settings({ view }) {
    (0, import_react8.useSyncExternalStore)((fn) => ctx.locale.subscribe(fn), () => ctx.locale.getSnapshot());
    return view === "page" ? /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(import_jsx_runtime9.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("style", { children: styles_default }),
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(SourceSettings, { t, onChange: notifySource })
    ] }) : null;
  }
  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: PACKAGE_ID,
    kind: COMPONENT_ID,
    keepMounted: true,
    title: () => t("title"),
    guide: [{ id: COMPONENT_ID, order: 90, title: () => t("title"), description: () => t("guideDescription") }]
  }));
  function Body({ sessionId, useTabInfo }) {
    const { tab } = useTabInfo();
    (0, import_react8.useSyncExternalStore)((fn) => ctx.locale.subscribe(fn), () => ctx.locale.getSnapshot());
    const key = tabKey(sessionId, tab.id);
    function registerDirty(check) {
      dirtyByTab.set(key, check);
      return () => {
        if (dirtyByTab.get(key) === check) dirtyByTab.delete(key);
      };
    }
    const navigation = ctx.get?.("pluginNavigation");
    return /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(import_jsx_runtime9.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("style", { children: styles_default }),
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(Workshop, { t, sessionId, signal: tab.signal, fileActions: tab.actions, bindCommands: tab.actions.bindCommands, registerDirty, visible: tab.visible, subscribeSource, openSettings: navigation && (() => navigation.openBundle(PACKAGE_ID)) }, sessionId)
    ] });
  }
  ctx.effect(() => ctx.slots.inject(seat, () => ctx.slots.register({ name: seat, key: PACKAGE_ID }, Body)));
  ctx.effect(() => ctx.slots.inject("plugins.bundle.config", () => ctx.slots.register({ name: "plugins.bundle.config", key: PACKAGE_ID }, Settings)));
}

return module.exports}});
